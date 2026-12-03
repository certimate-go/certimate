package pluginhost

import (
	"crypto/rand"
	"errors"
	"sync"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/pkg/plugin"
)

type JobState string

const (
	JobQueued      JobState = "queued"
	JobDownloading JobState = "downloading"
	JobVerifying   JobState = "verifying"
	JobExtracting  JobState = "extracting"
	JobReloading   JobState = "reloading"
	JobInstalled   JobState = "installed"
	JobFailed      JobState = "failed"
)

func (s JobState) Terminal() bool {
	return s == JobInstalled || s == JobFailed
}

type JobStatus struct {
	ID           string              `json:"id"`
	Source       plugin.MarketSource `json:"source"`
	ProviderType string              `json:"providerType"`
	Operation    opKind              `json:"operation"`
	State        JobState            `json:"state"`
	Error        string              `json:"error,omitempty"`
	ErrorReason  string              `json:"errorReason,omitempty"`
	Downloaded   int64               `json:"downloaded,omitempty"`
	Total        int64               `json:"total,omitempty"`
	Result       *ReloadResult       `json:"result,omitempty"`
}

type InstallJob struct {
	id           string
	source       plugin.MarketSource
	providerType string
	operation    opKind
	state        JobState
	err          string
	errorReason  string
	downloaded   int64
	total        int64
	result       *ReloadResult
	mu           sync.RWMutex
}

func newMarketJob(providerType string, operation opKind, source plugin.MarketSource) *InstallJob {
	return &InstallJob{id: rand.Text(), providerType: providerType, operation: operation, source: source, state: JobQueued}
}

func (j *InstallJob) setState(s JobState) {
	if j == nil {
		return
	}
	j.mu.Lock()
	j.state = s
	j.mu.Unlock()
}

func (j *InstallJob) fail(err error) {
	j.mu.Lock()
	j.state = JobFailed
	j.err = err.Error()
	if errors.Is(err, ErrOfficialChecksumMismatch) {
		j.errorReason = "official_checksum_mismatch"
	}
	j.mu.Unlock()
}

func (j *InstallJob) succeed(result *ReloadResult) {
	if j == nil {
		return
	}
	j.mu.Lock()
	j.state = JobInstalled
	j.result = result
	j.mu.Unlock()
}

func (j *InstallJob) setProgress(downloaded, total int64) {
	if j == nil {
		return
	}
	j.mu.Lock()
	j.downloaded = downloaded
	j.total = max(j.total, total)
	j.mu.Unlock()
}

func (j *InstallJob) Status() JobStatus {
	if j == nil {
		return JobStatus{}
	}
	j.mu.RLock()
	defer j.mu.RUnlock()
	total := max(0, j.total)
	return JobStatus{
		ID:           j.id,
		ProviderType: j.providerType,
		Operation:    j.operation,
		Source:       j.source,
		State:        j.state,
		Error:        j.err,
		ErrorReason:  j.errorReason,
		Downloaded:   j.downloaded,
		Total:        total,
		Result:       j.result,
	}
}

type jobStore struct {
	mu   sync.Mutex
	jobs map[string]*InstallJob
}

func newJobStore() *jobStore {
	return &jobStore{jobs: make(map[string]*InstallJob)}
}

func (s *jobStore) get(providerType string) *InstallJob {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.jobs[providerType]
}

func (s *jobStore) set(j *InstallJob) {
	s.mu.Lock()
	s.jobs[j.providerType] = j
	s.mu.Unlock()
}

type opKind string

const (
	opNone    opKind = ""
	opInstall opKind = "install"
	opUpdate  opKind = "update"
	opDelete  opKind = "delete"
)

type pluginOps struct {
	mu     sync.Mutex
	active map[string]opKind
}

func newPluginOps() *pluginOps {
	return &pluginOps{active: make(map[string]opKind)}
}

var ErrOpInProgress = domain.NewError(409, "market: another operation is in progress for this plugin")

func (p *pluginOps) claim(providerType string, kind opKind) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if cur := p.active[providerType]; cur != opNone {
		return ErrOpInProgress
	}
	p.active[providerType] = kind
	return nil
}

func (p *pluginOps) release(providerType string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	delete(p.active, providerType)
}

func (p *pluginOps) complete(job *InstallJob, result *ReloadResult, err error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	delete(p.active, job.providerType)
	if err != nil {
		job.fail(err)
	} else {
		job.succeed(result)
	}
}

func (s *jobStore) active() []JobStatus {
	s.mu.Lock()
	defer s.mu.Unlock()
	statuses := make([]JobStatus, 0)
	for _, job := range s.jobs {
		if status := job.Status(); !status.State.Terminal() {
			statuses = append(statuses, status)
		}
	}
	return statuses
}

func (s *jobStore) removeSource(source string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for provider, job := range s.jobs {
		if job.source.ID == source {
			delete(s.jobs, provider)
		}
	}
}
