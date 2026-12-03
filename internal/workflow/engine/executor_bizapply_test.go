package engine

import (
	"context"
	"errors"
	"log/slog"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/internal/domain"
)

var errObtainStarted = errors.New("obtain certificate started")

type stubAccessRepo struct {
	calls int
	err   error
}

func (r *stubAccessRepo) GetById(ctx context.Context, id string) (*domain.Access, error) {
	r.calls++
	if r.err != nil {
		return nil, r.err
	}
	return nil, errObtainStarted
}

func (r *stubAccessRepo) Save(ctx context.Context, access *domain.Access) (*domain.Access, error) {
	return access, nil
}

type stubCertificateRepo struct {
	certs []*domain.Certificate
	err   error
}

func (r *stubCertificateRepo) GetById(ctx context.Context, id string) (*domain.Certificate, error) {
	if r.err != nil {
		return nil, r.err
	}
	for _, cert := range r.certs {
		if cert.Id == id && (cert.DeletedAt == nil || cert.DeletedAt.IsZero()) {
			return cert, nil
		}
	}
	return nil, domain.ErrRecordNotFound
}

func (r *stubCertificateRepo) GetByWorkflowIdAndNodeId(ctx context.Context, workflowId string, workflowNodeId string) (*domain.Certificate, error) {
	if r.err != nil {
		return nil, r.err
	}
	for i := len(r.certs) - 1; i >= 0; i-- {
		cert := r.certs[i]
		if cert.WorkflowId == workflowId && cert.WorkflowNodeId == workflowNodeId && (cert.DeletedAt == nil || cert.DeletedAt.IsZero()) {
			return cert, nil
		}
	}
	return nil, domain.ErrRecordNotFound
}

func (r *stubCertificateRepo) GetByWorkflowRunIdAndNodeId(ctx context.Context, workflowRunId string, workflowNodeId string) (*domain.Certificate, error) {
	if r.err != nil {
		return nil, r.err
	}
	for i := len(r.certs) - 1; i >= 0; i-- {
		cert := r.certs[i]
		if cert.WorkflowRunId == workflowRunId && cert.WorkflowNodeId == workflowNodeId && (cert.DeletedAt == nil || cert.DeletedAt.IsZero()) {
			return cert, nil
		}
	}
	return nil, domain.ErrRecordNotFound
}

func (r *stubCertificateRepo) Save(ctx context.Context, certificate *domain.Certificate) (*domain.Certificate, error) {
	r.certs = append(r.certs, certificate)
	return certificate, nil
}

type stubWorkflowOutputRepo struct {
	outputs map[string]*domain.WorkflowOutput
	err     error
}

func (r *stubWorkflowOutputRepo) GetByWorkflowIdAndNodeId(ctx context.Context, workflowId string, workflowNodeId string) (*domain.WorkflowOutput, error) {
	if r.err != nil {
		return nil, r.err
	}
	if out, ok := r.outputs[workflowId+":"+workflowNodeId]; ok {
		return out, nil
	}
	return nil, domain.ErrRecordNotFound
}

func (r *stubWorkflowOutputRepo) Save(ctx context.Context, workflowOutput *domain.WorkflowOutput) (*domain.WorkflowOutput, error) {
	if r.outputs == nil {
		r.outputs = make(map[string]*domain.WorkflowOutput)
	}
	r.outputs[workflowOutput.WorkflowId+":"+workflowOutput.NodeId] = workflowOutput
	return workflowOutput, nil
}

type stubWorkflowRunRepo struct {
	runs  map[string]*domain.WorkflowRun
	err   error
	calls int
}

func (r *stubWorkflowRunRepo) GetById(ctx context.Context, id string) (*domain.WorkflowRun, error) {
	r.calls++
	if r.err != nil {
		return nil, r.err
	}
	if run, ok := r.runs[id]; ok {
		return run, nil
	}
	return nil, domain.ErrRecordNotFound
}

func makeApplyNode(id string, domains string, skipBeforeExpiryDays int) *Node {
	return &Node{
		Id:   id,
		Type: NodeTypeBizApply,
		Data: domain.WorkflowNodeData{
			Name: "Apply",
			Config: domain.WorkflowNodeConfig{
				"domains":              domains,
				"contactEmail":         "admin@example.com",
				"provider":             "cloudflare",
				"providerAccessId":     "access-1",
				"skipBeforeExpiryDays": skipBeforeExpiryDays,
			},
		},
	}
}

func makeApplyExecCtx(workflowId string, runId string, node *Node) *NodeExecutionContext {
	graph := &Graph{
		Nodes: []*Node{
			{Id: "start-1", Type: NodeTypeStart},
			node,
			{Id: "end-1", Type: NodeTypeEnd},
		},
	}
	return (&NodeExecutionContext{}).
		SetExecutingWorkflow(workflowId, runId, graph).
		SetExecutingNode(node).
		SetContext(context.Background())
}

func findOutput(res *NodeExecutionResult, nodeId string, name string) (InOutState, bool) {
	for _, out := range res.Outputs {
		if out.NodeId == nodeId && out.Name == name {
			return out, true
		}
	}
	return InOutState{}, false
}

func findVariable(res *NodeExecutionResult, scope string, key string) (VariableState, bool) {
	for _, v := range res.Variables {
		if v.Scope == scope && v.Key == key {
			return v, true
		}
	}
	return VariableState{}, false
}

func TestBizApplyNodeExecutorReuseIssuedCertificate(t *testing.T) {
	now := time.Now()

	t.Run("reuses saved certificate when apply output is missing after deployment failure", func(t *testing.T) {
		applyNode := makeApplyNode("apply-1", "example.com", 30)
		cert := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-1"},
			SubjectAltNames:   "example.com",
			ValidityNotBefore: now.Add(-2 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(58 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-1",
			WorkflowNodeId:    "apply-1",
		}

		accessRepo := &stubAccessRepo{}
		wfrunRepo := &stubWorkflowRunRepo{
			runs: map[string]*domain.WorkflowRun{
				"run-1": {
					Meta:       domain.Meta{Id: "run-1"},
					WorkflowId: "wf-1",
					Status:     domain.WorkflowRunStatusTypeFailed,
					Graph: &domain.WorkflowGraph{
						Nodes: []*domain.WorkflowNode{
							{Id: "start-1", Type: NodeTypeStart},
							makeApplyNode("apply-1", "example.com", 30),
							{Id: "deploy-1", Type: NodeTypeBizDeploy},
							{Id: "end-1", Type: NodeTypeEnd},
						},
					},
				},
			},
		}
		executor := &bizApplyNodeExecutor{
			nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
			accessRepo:      accessRepo,
			certificateRepo: &stubCertificateRepo{certs: []*domain.Certificate{cert}},
			wfoutputRepo:    &stubWorkflowOutputRepo{},
			wfrunRepo:       wfrunRepo,
		}

		res, err := executor.Execute(makeApplyExecCtx("wf-1", "run-2", applyNode))
		require.NoError(t, err)
		assert.Equal(t, 0, accessRepo.calls)
		assert.Equal(t, 1, wfrunRepo.calls)

		out, ok := findOutput(res, "apply-1", "certificate")
		require.True(t, ok)
		assert.Equal(t, stateIOTypeRef, out.Type)
		assert.Equal(t, "certificate#cert-1", out.Value)
		assert.False(t, out.Persistent)

		skipped, ok := findVariable(res, "apply-1", stateVarKeyNodeSkipped)
		require.True(t, ok)
		assert.Equal(t, true, skipped.Value)

		commonName, ok := findVariable(res, "apply-1", stateVarKeyCertificateCommonName)
		require.True(t, ok)
		assert.Equal(t, "example.com", commonName.Value)

		validity, ok := findVariable(res, "", stateVarKeyCertificateValidity)
		require.True(t, ok)
		assert.Equal(t, true, validity.Value)
	})

	t.Run("stale output from older issuance compares new certificate against its own run configuration", func(t *testing.T) {
		cert1 := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-1"},
			SubjectAltNames:   "old.example.com",
			ValidityNotBefore: now.Add(-40 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(20 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-1",
			WorkflowNodeId:    "apply-1",
		}
		cert2 := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-2"},
			SubjectAltNames:   "new.example.com",
			ValidityNotBefore: now.Add(-1 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(60 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-2",
			WorkflowNodeId:    "apply-1",
		}
		staleOutput := &domain.WorkflowOutput{
			WorkflowId: "wf-1",
			RunId:      "run-1",
			NodeId:     "apply-1",
			NodeConfig: makeApplyNode("apply-1", "old.example.com", 30).Data.Config,
			Succeeded:  true,
		}
		runs := map[string]*domain.WorkflowRun{
			"run-2": {
				Meta:       domain.Meta{Id: "run-2"},
				WorkflowId: "wf-1",
				Status:     domain.WorkflowRunStatusTypeFailed,
				Graph: &domain.WorkflowGraph{
					Nodes: []*domain.WorkflowNode{makeApplyNode("apply-1", "new.example.com", 30)},
				},
			},
		}

		// Current config matches run-2 (differs from stale run-1 output): should skip and reuse cert-2.
		accessRepo := &stubAccessRepo{}
		wfrunRepo := &stubWorkflowRunRepo{runs: runs}
		executor := &bizApplyNodeExecutor{
			nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
			accessRepo:      accessRepo,
			certificateRepo: &stubCertificateRepo{certs: []*domain.Certificate{cert1, cert2}},
			wfoutputRepo:    &stubWorkflowOutputRepo{outputs: map[string]*domain.WorkflowOutput{"wf-1:apply-1": staleOutput}},
			wfrunRepo:       wfrunRepo,
		}

		res, err := executor.Execute(makeApplyExecCtx("wf-1", "run-3", makeApplyNode("apply-1", "new.example.com", 30)))
		require.NoError(t, err)
		assert.Equal(t, 0, accessRepo.calls)
		assert.Equal(t, 1, wfrunRepo.calls)

		out, ok := findOutput(res, "apply-1", "certificate")
		require.True(t, ok)
		assert.Equal(t, "certificate#cert-2", out.Value)

		skipped, ok := findVariable(res, "apply-1", stateVarKeyNodeSkipped)
		require.True(t, ok)
		assert.Equal(t, true, skipped.Value)

		// Current config matches stale run-1 output (differs from run-2): must not skip.
		accessRepo = &stubAccessRepo{}
		executor.accessRepo = accessRepo
		res, err = executor.Execute(makeApplyExecCtx("wf-1", "run-3", makeApplyNode("apply-1", "old.example.com", 30)))
		require.ErrorIs(t, err, errObtainStarted)
		assert.Equal(t, 1, accessRepo.calls)

		skipped, ok = findVariable(res, "apply-1", stateVarKeyNodeSkipped)
		require.True(t, ok)
		assert.Equal(t, false, skipped.Value)
	})

	t.Run("ordinary matching output skips without loading workflow run", func(t *testing.T) {
		node := makeApplyNode("apply-1", "example.com", 30)
		cert := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-1"},
			SubjectAltNames:   "example.com",
			ValidityNotBefore: now.Add(-1 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(60 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-1",
			WorkflowNodeId:    "apply-1",
		}
		matchingOutput := &domain.WorkflowOutput{
			WorkflowId: "wf-1",
			RunId:      "run-1",
			NodeId:     "apply-1",
			NodeConfig: node.Data.Config,
			Succeeded:  true,
		}

		accessRepo := &stubAccessRepo{}
		wfrunRepo := &stubWorkflowRunRepo{}
		executor := &bizApplyNodeExecutor{
			nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
			accessRepo:      accessRepo,
			certificateRepo: &stubCertificateRepo{certs: []*domain.Certificate{cert}},
			wfoutputRepo:    &stubWorkflowOutputRepo{outputs: map[string]*domain.WorkflowOutput{"wf-1:apply-1": matchingOutput}},
			wfrunRepo:       wfrunRepo,
		}

		res, err := executor.Execute(makeApplyExecCtx("wf-1", "run-2", node))
		require.NoError(t, err)
		assert.Equal(t, 0, accessRepo.calls)
		assert.Equal(t, 0, wfrunRepo.calls)

		out, ok := findOutput(res, "apply-1", "certificate")
		require.True(t, ok)
		assert.Equal(t, "certificate#cert-1", out.Value)

		skipped, ok := findVariable(res, "apply-1", stateVarKeyNodeSkipped)
		require.True(t, ok)
		assert.Equal(t, true, skipped.Value)
	})

	t.Run("changed issuance configuration re-applies", func(t *testing.T) {
		cert := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-1"},
			SubjectAltNames:   "example.com",
			ValidityNotBefore: now.Add(-1 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(60 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-1",
			WorkflowNodeId:    "apply-1",
		}

		accessRepo := &stubAccessRepo{}
		executor := &bizApplyNodeExecutor{
			nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
			accessRepo:      accessRepo,
			certificateRepo: &stubCertificateRepo{certs: []*domain.Certificate{cert}},
			wfoutputRepo:    &stubWorkflowOutputRepo{},
			wfrunRepo: &stubWorkflowRunRepo{
				runs: map[string]*domain.WorkflowRun{
					"run-1": {
						Meta:       domain.Meta{Id: "run-1"},
						WorkflowId: "wf-1",
						Graph: &domain.WorkflowGraph{
							Nodes: []*domain.WorkflowNode{makeApplyNode("apply-1", "example.com", 30)},
						},
					},
				},
			},
		}

		res, err := executor.Execute(makeApplyExecCtx("wf-1", "run-2", makeApplyNode("apply-1", "changed.example.com", 30)))
		require.ErrorIs(t, err, errObtainStarted)
		assert.Equal(t, 1, accessRepo.calls)

		skipped, ok := findVariable(res, "apply-1", stateVarKeyNodeSkipped)
		require.True(t, ok)
		assert.Equal(t, false, skipped.Value)
	})

	t.Run("certificate inside renewal window re-applies", func(t *testing.T) {
		cert := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-1"},
			SubjectAltNames:   "example.com",
			ValidityNotBefore: now.Add(-80 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(10 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-1",
			WorkflowNodeId:    "apply-1",
		}

		accessRepo := &stubAccessRepo{}
		executor := &bizApplyNodeExecutor{
			nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
			accessRepo:      accessRepo,
			certificateRepo: &stubCertificateRepo{certs: []*domain.Certificate{cert}},
			wfoutputRepo:    &stubWorkflowOutputRepo{},
			wfrunRepo: &stubWorkflowRunRepo{
				runs: map[string]*domain.WorkflowRun{
					"run-1": {
						Meta:       domain.Meta{Id: "run-1"},
						WorkflowId: "wf-1",
						Graph: &domain.WorkflowGraph{
							Nodes: []*domain.WorkflowNode{makeApplyNode("apply-1", "example.com", 30)},
						},
					},
				},
			},
		}

		res, err := executor.Execute(makeApplyExecCtx("wf-1", "run-2", makeApplyNode("apply-1", "example.com", 30)))
		require.ErrorIs(t, err, errObtainStarted)
		assert.Equal(t, 1, accessRepo.calls)

		skipped, ok := findVariable(res, "apply-1", stateVarKeyNodeSkipped)
		require.True(t, ok)
		assert.Equal(t, false, skipped.Value)
	})

	t.Run("absent or incompatible issuance snapshot retains normal issuance path", func(t *testing.T) {
		cert := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-1"},
			SubjectAltNames:   "example.com",
			ValidityNotBefore: now.Add(-1 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(60 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-1",
			WorkflowNodeId:    "apply-1",
		}

		cases := []struct {
			name string
			runs map[string]*domain.WorkflowRun
		}{
			{
				name: "absent workflow run",
				runs: nil,
			},
			{
				name: "incompatible node type in snapshot",
				runs: map[string]*domain.WorkflowRun{
					"run-1": {
						Meta:       domain.Meta{Id: "run-1"},
						WorkflowId: "wf-1",
						Graph: &domain.WorkflowGraph{
							Nodes: []*domain.WorkflowNode{{Id: "apply-1", Type: NodeTypeBizDeploy}},
						},
					},
				},
			},
		}

		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				accessRepo := &stubAccessRepo{}
				executor := &bizApplyNodeExecutor{
					nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
					accessRepo:      accessRepo,
					certificateRepo: &stubCertificateRepo{certs: []*domain.Certificate{cert}},
					wfoutputRepo:    &stubWorkflowOutputRepo{},
					wfrunRepo:       &stubWorkflowRunRepo{runs: tc.runs},
				}

				res, err := executor.Execute(makeApplyExecCtx("wf-1", "run-2", makeApplyNode("apply-1", "example.com", 30)))
				require.ErrorIs(t, err, errObtainStarted)
				assert.Equal(t, 1, accessRepo.calls)

				skipped, ok := findVariable(res, "apply-1", stateVarKeyNodeSkipped)
				require.True(t, ok)
				assert.Equal(t, false, skipped.Value)
			})
		}
	})

	t.Run("storage errors surface", func(t *testing.T) {
		storageErr := errors.New("storage unavailable")
		cert := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-1"},
			SubjectAltNames:   "example.com",
			ValidityNotBefore: now.Add(-1 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(60 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-1",
			WorkflowNodeId:    "apply-1",
		}

		cases := []struct {
			name     string
			executor *bizApplyNodeExecutor
		}{
			{
				name: "workflow output repository error",
				executor: &bizApplyNodeExecutor{
					nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
					accessRepo:      &stubAccessRepo{},
					certificateRepo: &stubCertificateRepo{},
					wfoutputRepo:    &stubWorkflowOutputRepo{err: storageErr},
					wfrunRepo:       &stubWorkflowRunRepo{},
				},
			},
			{
				name: "certificate repository error",
				executor: &bizApplyNodeExecutor{
					nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
					accessRepo:      &stubAccessRepo{},
					certificateRepo: &stubCertificateRepo{err: storageErr},
					wfoutputRepo:    &stubWorkflowOutputRepo{},
					wfrunRepo:       &stubWorkflowRunRepo{},
				},
			},
			{
				name: "workflow run repository error",
				executor: &bizApplyNodeExecutor{
					nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
					accessRepo:      &stubAccessRepo{},
					certificateRepo: &stubCertificateRepo{certs: []*domain.Certificate{cert}},
					wfoutputRepo:    &stubWorkflowOutputRepo{},
					wfrunRepo:       &stubWorkflowRunRepo{err: storageErr},
				},
			},
		}

		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				_, err := tc.executor.Execute(makeApplyExecCtx("wf-1", "run-2", makeApplyNode("apply-1", "example.com", 30)))
				require.ErrorIs(t, err, storageErr)
				assert.Equal(t, 0, tc.executor.accessRepo.(*stubAccessRepo).calls)
			})
		}
	})

	t.Run("another node certificate cannot satisfy lookup", func(t *testing.T) {
		otherNodeCert := &domain.Certificate{
			Meta:              domain.Meta{Id: "cert-other"},
			SubjectAltNames:   "example.com",
			ValidityNotBefore: now.Add(-1 * 24 * time.Hour),
			ValidityNotAfter:  now.Add(60 * 24 * time.Hour),
			WorkflowId:        "wf-1",
			WorkflowRunId:     "run-1",
			WorkflowNodeId:    "apply-other",
		}

		accessRepo := &stubAccessRepo{}
		executor := &bizApplyNodeExecutor{
			nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
			accessRepo:      accessRepo,
			certificateRepo: &stubCertificateRepo{certs: []*domain.Certificate{otherNodeCert}},
			wfoutputRepo:    &stubWorkflowOutputRepo{},
			wfrunRepo: &stubWorkflowRunRepo{
				runs: map[string]*domain.WorkflowRun{
					"run-1": {
						Meta:       domain.Meta{Id: "run-1"},
						WorkflowId: "wf-1",
						Graph: &domain.WorkflowGraph{
							Nodes: []*domain.WorkflowNode{
								makeApplyNode("apply-other", "example.com", 30),
								makeApplyNode("apply-1", "example.com", 30),
							},
						},
					},
				},
			},
		}

		res, err := executor.Execute(makeApplyExecCtx("wf-1", "run-2", makeApplyNode("apply-1", "example.com", 30)))
		require.ErrorIs(t, err, errObtainStarted)
		assert.Equal(t, 1, accessRepo.calls)

		_, ok := findOutput(res, "apply-1", "certificate")
		assert.False(t, ok)

		skipped, ok := findVariable(res, "apply-1", stateVarKeyNodeSkipped)
		require.True(t, ok)
		assert.Equal(t, false, skipped.Value)
	})
}
