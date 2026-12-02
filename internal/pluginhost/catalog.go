package pluginhost

import (
	"errors"
	"fmt"
	"maps"
	"os"
	"runtime"
	"sort"
	"strings"
	"sync"
	"sync/atomic"

	"github.com/certimate-go/certimate/internal/certacme/certifiers"
	"github.com/certimate-go/certimate/internal/certmgmt/deployers"
	"github.com/certimate-go/certimate/internal/certmgmt/purgers"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/notify/notifiers"
	"github.com/certimate-go/certimate/internal/providerschema"
	"github.com/certimate-go/certimate/pkg/plugin"
)

const (
	SourcePlugin      = "plugin"
	SourceMarketplace = "marketplace"
)

var ErrAccessOwnerInUse = errors.New("pluginhost: access owner still in use")

type AccessOwnerInUseError struct {
	ProviderType string   `json:"providerType"`
	AccessType   string   `json:"accessType"`
	Dependents   []string `json:"dependents"`
}

func (e *AccessOwnerInUseError) Error() string {
	return fmt.Sprintf("%s: plugin %q owns access type %q still used by %s; remove them first", ErrAccessOwnerInUse, e.ProviderType, e.AccessType, strings.Join(e.Dependents, ", "))
}

func (e *AccessOwnerInUseError) Unwrap() error {
	return ErrAccessOwnerInUse
}

type CatalogEntry struct {
	Source               string                       `json:"source"`
	Capability           string                       `json:"capability"`
	ProviderType         string                       `json:"providerType"`
	ProviderAliases      []string                     `json:"providerAliases,omitempty"`
	AccessProviderType   string                       `json:"accessProviderType"`
	OwnsAccess           bool                         `json:"ownsAccess"`
	Category             string                       `json:"category"`
	DisplayNameKey       string                       `json:"displayNameKey"`
	AccessDisplayNameKey string                       `json:"accessDisplayNameKey"`
	Icon                 string                       `json:"icon,omitempty"`
	I18n                 map[string]map[string]string `json:"i18n,omitempty"`
	AccessUsages         []string                     `json:"accessUsages,omitempty"`
	Priority             int                          `json:"priority"`
	Description          string                       `json:"description,omitempty"`
	Deployers            []string                     `json:"deployers,omitempty"`
}

type Catalog struct {
	mu          sync.RWMutex
	entries     []*CatalogEntry
	plugins     map[string]*registeredPlugin
	owner       string
	runtimeDirs *runtimeDirectorySet
}

var catalogSequence atomic.Uint64

func NewCatalog() *Catalog {
	return &Catalog{plugins: make(map[string]*registeredPlugin), owner: fmt.Sprintf("plugin-catalog-%d", catalogSequence.Add(1)), runtimeDirs: &runtimeDirectorySet{dirs: make(map[string]runtimeDirectoryState)}}
}

func (c *Catalog) Add(entry *CatalogEntry) {
	c.mu.Lock()
	defer c.mu.Unlock()
	for i, existing := range c.entries {
		if existing.ProviderType == entry.ProviderType {
			c.entries[i] = entry
			c.sortLocked()
			c.buildDeployersLocked()
			return
		}
	}
	c.entries = append(c.entries, entry)
	c.sortLocked()
	c.buildDeployersLocked()
}

func (c *Catalog) sortLocked() {
	sort.SliceStable(c.entries, func(i, j int) bool {
		if c.entries[i].Priority != c.entries[j].Priority {
			return c.entries[i].Priority > c.entries[j].Priority
		}
		return c.entries[i].ProviderType < c.entries[j].ProviderType
	})
}

func (c *Catalog) buildDeployersLocked() {
	byAccess := make(map[string][]string)
	for _, e := range c.entries {
		if e.Capability == plugin.CapabilityDeploy {
			byAccess[e.AccessProviderType] = append(byAccess[e.AccessProviderType], e.ProviderType)
		}
	}
	for _, e := range c.entries {
		e.Deployers = byAccess[e.ProviderType]
	}
}

func (c *Catalog) Entries() []CatalogEntry {
	c.mu.RLock()
	defer c.mu.RUnlock()
	out := make([]CatalogEntry, len(c.entries))
	for i, e := range c.entries {
		out[i] = *e
	}
	return out
}

func (c *Catalog) Remove(providerType string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.removeEntryLocked(providerType) {
		c.buildDeployersLocked()
	}
}

func (c *Catalog) removeEntryLocked(providerType string) bool {
	for i, entry := range c.entries {
		if entry.ProviderType == providerType {
			c.entries = append(c.entries[:i], c.entries[i+1:]...)
			return true
		}
	}
	return false
}

func (c *Catalog) I18nBundles() map[string]map[string]map[string]string {
	c.mu.RLock()
	defer c.mu.RUnlock()
	out := make(map[string]map[string]map[string]string, len(c.entries))
	for _, e := range c.entries {
		if len(e.I18n) == 0 {
			continue
		}
		out[e.ProviderType] = e.I18n
	}
	return out
}

func (c *Catalog) registered() map[string]*registeredPlugin {
	c.mu.RLock()
	defer c.mu.RUnlock()
	out := make(map[string]*registeredPlugin, len(c.plugins))
	maps.Copy(out, c.plugins)
	return out
}

func (c *Catalog) DNSPlugin(providerType domain.ACMEDns01ProviderType) *plugin.DiscoveredPlugin {
	c.mu.RLock()
	defer c.mu.RUnlock()
	canonical, _, err := certifiers.ACMEDns01Registries.Lookup(providerType)
	if err != nil {
		return nil
	}
	if p := c.plugins[string(canonical)]; p != nil {
		if factory, ok := p.factory.(*pluginDnsChallengerFactory); ok {
			return factory.dp
		}
	}
	return nil
}

func (c *Catalog) resolveAccessOwnership(prepared []*registeredPlugin) ([]*registeredPlugin, []error) {
	registeredOwners := c.accessOwners()

	sorted := make([]*registeredPlugin, len(prepared))
	copy(sorted, prepared)
	sort.SliceStable(sorted, func(i, j int) bool {
		return sorted[i].source.Manifest.ProviderType < sorted[j].source.Manifest.ProviderType
	})

	owners := make(map[string]string)
	var errs []error
	failed := make(map[*registeredPlugin]bool)
	for _, p := range sorted {
		if !p.ownsAccess {
			continue
		}
		name := p.source.Manifest.ProviderType
		if existing, ok := owners[p.accessType]; ok && existing != name {
			errs = append(errs, fmt.Errorf("plugin %q and plugin %q both claim ownership of access type %q; keep exactly one access schema", existing, name, p.accessType))
			failed[p] = true
			continue
		}
		if existing, ok := registeredOwners[p.accessType]; ok && existing != name {
			errs = append(errs, fmt.Errorf("plugin %q and plugin %q both claim ownership of access type %q; keep exactly one access schema", existing, name, p.accessType))
			failed[p] = true
			continue
		}
		owners[p.accessType] = name
	}
	for _, p := range sorted {
		if p.ownsAccess || failed[p] {
			continue
		}
		accessType := p.accessType
		name := p.source.Manifest.ProviderType
		_, preparedOwned := owners[accessType]
		registeredOwner, registeredOwned := registeredOwners[accessType]
		if preparedOwned || (registeredOwned && registeredOwner != name) || isCoreOwnedAccessType(accessType) {
			continue
		}
		errs = append(errs, fmt.Errorf("plugin %q reuses access type %q but no owner is installed and it is not a built-in; install the access owner plugin first", name, accessType))
		failed[p] = true
	}

	ordered := make([]*registeredPlugin, 0, len(sorted))
	for _, p := range sorted {
		if !failed[p] && p.ownsAccess {
			ordered = append(ordered, p)
		}
	}
	for _, p := range sorted {
		if !failed[p] && !p.ownsAccess {
			ordered = append(ordered, p)
		}
	}
	return ordered, errs
}

func (c *Catalog) accessOwners() map[string]string {
	c.mu.RLock()
	defer c.mu.RUnlock()
	owners := make(map[string]string, len(c.plugins))
	for name, p := range c.plugins {
		if p.ownsAccess {
			owners[p.accessType] = name
		}
	}
	return owners
}

func (c *Catalog) accessReusers(accessType string) []string {
	c.mu.RLock()
	defer c.mu.RUnlock()
	var reusers []string
	for name, p := range c.plugins {
		if !p.ownsAccess && p.accessType == accessType {
			reusers = append(reusers, name)
		}
	}
	sort.Strings(reusers)
	return reusers
}

func (c *Catalog) refuseRemoval(name string) error {
	c.mu.RLock()
	defer c.mu.RUnlock()
	p, ok := c.plugins[name]
	if !ok || !p.ownsAccess {
		return nil
	}
	var reusers []string
	for other, q := range c.plugins {
		if other != name && !q.ownsAccess && q.accessType == p.accessType {
			reusers = append(reusers, other)
		}
	}
	if len(reusers) == 0 {
		return nil
	}
	sort.Strings(reusers)
	return &AccessOwnerInUseError{ProviderType: name, AccessType: p.accessType, Dependents: reusers}
}

func (c *Catalog) publish(p *registeredPlugin) error {
	name := p.source.Manifest.ProviderType
	c.mu.Lock()
	defer c.mu.Unlock()
	if err := c.registerFactoryLocked(name, p); err != nil {
		return err
	}
	providerschema.Envelopes.ReplaceOwner(c.owner+":"+name, p.envelopes)
	if previous := c.plugins[name]; previous != nil && previous.source.InstallDir != "" && previous.source.Dir != p.source.Dir {
		c.runtimeDirs.retire(previous.source.Dir)
	}
	c.plugins[name] = p
	c.addRuntimeCleanup(p)
	c.removeEntryLocked(name)
	c.entries = append(c.entries, p.entry)
	c.sortLocked()
	c.buildDeployersLocked()
	reconcileAccessCheckRegistration(p)
	return nil
}

func (c *Catalog) addRuntimeCleanup(p *registeredPlugin) {
	if p.runtimeDir != "" {
		c.runtimeDirs.retain(p.runtimeDir, true)
		dir := runtimeDirectory{set: c.runtimeDirs, path: p.runtimeDir}
		runtime.AddCleanup(p.runtimePlugin, releaseRuntimeDirectory, dir)
	}
	if p.source.InstallDir != "" {
		c.runtimeDirs.retain(p.source.Dir, false)
		dir := runtimeDirectory{set: c.runtimeDirs, path: p.source.Dir}
		runtime.AddCleanup(p.runtimePlugin, releaseRuntimeDirectory, dir)
	}
}

func (c *Catalog) registerFactoryLocked(name string, p *registeredPlugin) error {
	switch p.capability {
	case plugin.CapabilityDns:
		return certifiers.ACMEDns01Registries.SetOwned(domain.ACMEDns01ProviderType(name), c.owner, p.newChallenger, dnsProviderAliases(p.source.Manifest)...)
	case plugin.CapabilityNotify:
		return notifiers.Registries.SetOwned(domain.NotificationProviderType(name), c.owner, p.newNotifier)
	case plugin.CapabilityPurge:
		return purgers.Registries.SetOwned(domain.PurgeProviderType(name), c.owner, p.newPurger)
	default:
		return deployers.Registries.SetOwned(domain.DeploymentProviderType(name), c.owner, p.newDeployer)
	}
}

func (c *Catalog) unregisterFactoryLocked(name string, p *registeredPlugin) {
	switch p.capability {
	case plugin.CapabilityDns:
		certifiers.ACMEDns01Registries.RemoveOwned(domain.ACMEDns01ProviderType(name), c.owner)
	case plugin.CapabilityNotify:
		notifiers.Registries.RemoveOwned(domain.NotificationProviderType(name), c.owner)
	case plugin.CapabilityPurge:
		purgers.Registries.RemoveOwned(domain.PurgeProviderType(name), c.owner)
	default:
		deployers.Registries.RemoveOwned(domain.DeploymentProviderType(name), c.owner)
	}
}

func (c *Catalog) unregister(name string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	p, ok := c.plugins[name]
	if !ok {
		return
	}
	c.unregisterFactoryLocked(name, p)
	providerschema.Envelopes.ReplaceOwner(c.owner+":"+name, nil)
	delete(c.plugins, name)
	c.removeEntryLocked(name)
	c.buildDeployersLocked()
	dropAccessCheckRegistration(p)
}

func (c *Catalog) Close() {
	for name := range c.registered() {
		c.unregister(name)
	}
	c.runtimeDirs.close()
}

type runtimeDirectorySet struct {
	mu   sync.Mutex
	dirs map[string]runtimeDirectoryState
}

type runtimeDirectoryState struct {
	references int
	retired    bool
	temporary  bool
}

type runtimeDirectory struct {
	set  *runtimeDirectorySet
	path string
}

func (s *runtimeDirectorySet) retain(dir string, temporary bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	state := s.dirs[dir]
	state.references++
	state.retired = temporary
	state.temporary = temporary
	s.dirs[dir] = state
}

func (s *runtimeDirectorySet) retire(dir string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	state := s.dirs[dir]
	state.retired = true
	s.save(dir, state)
}

func (s *runtimeDirectorySet) release(dir string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	state, ok := s.dirs[dir]
	if !ok {
		return
	}
	state.references--
	s.save(dir, state)
}

func (s *runtimeDirectorySet) save(dir string, state runtimeDirectoryState) {
	if state.retired && state.references == 0 {
		if err := os.RemoveAll(dir); err == nil {
			delete(s.dirs, dir)
			return
		}
	}
	s.dirs[dir] = state
}

func (s *runtimeDirectorySet) close() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for dir, state := range s.dirs {
		if state.temporary {
			if err := os.RemoveAll(dir); err == nil {
				delete(s.dirs, dir)
			}
		} else if state.retired && state.references == 0 {
			s.save(dir, state)
		}
	}
}

func releaseRuntimeDirectory(dir runtimeDirectory) {
	dir.set.release(dir.path)
}
