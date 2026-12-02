package repository

import (
	"context"
	"fmt"

	"github.com/certimate-go/certimate/internal/app"
	"github.com/certimate-go/certimate/internal/domain"
)

type StatisticsRepository struct{}

func NewStatisticsRepository() *StatisticsRepository {
	return &StatisticsRepository{}
}

func (r *StatisticsRepository) Get(ctx context.Context) (*domain.Statistics, error) {
	statistics := &domain.Statistics{}

	if err := app.GetDB().NewQuery(fmt.Sprintf(`SELECT COUNT(*),
		COUNT(*) FILTER (WHERE expiryState = 'expiringSoon'),
		COUNT(*) FILTER (WHERE expiryState = 'expiringSoon' AND replacementId = ''),
		COUNT(*) FILTER (WHERE expiryState = 'expired')
		FROM %s`, domain.CollectionNameCertificateSummary)).
		WithContext(ctx).Row(&statistics.CertificateTotal, &statistics.CertificateExpiringSoon,
		&statistics.CertificateExpiringWithoutReplacement, &statistics.CertificateExpired); err != nil {
		return nil, err
	}

	// 统计所有工作流
	rsWorkflowTotal := struct {
		Total int `db:"total"`
	}{}
	if err := app.GetDB().
		NewQuery(fmt.Sprintf("SELECT COUNT(*) AS total FROM %s", domain.CollectionNameWorkflow)).
		One(&rsWorkflowTotal); err != nil {
		return nil, err
	}
	statistics.WorkflowTotal = rsWorkflowTotal.Total

	// 统计已启用工作流
	rsWorkflowEnabledTotal := struct {
		Total int `db:"total"`
	}{}
	if err := app.GetDB().
		NewQuery(fmt.Sprintf("SELECT COUNT(*) AS total FROM %s WHERE enabled IS TRUE", domain.CollectionNameWorkflow)).
		One(&rsWorkflowEnabledTotal); err != nil {
		return nil, err
	}
	statistics.WorkflowEnabled = rsWorkflowEnabledTotal.Total
	statistics.WorkflowDisabled = rsWorkflowTotal.Total - rsWorkflowEnabledTotal.Total

	return statistics, nil
}
