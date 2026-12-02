import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { IconChevronRight } from "@tabler/icons-react";
import { Typography } from "antd";
import dayjs from "dayjs";

import { type WorkflowCertificateExpiry } from "@/repository/workflowCertificateExpirations";

interface WorkflowCertificateExpirationsProps {
  workflowId: string;
  certificates: WorkflowCertificateExpiry[];
  warningDays: number;
}

const WorkflowCertificateExpirations = ({ workflowId, certificates, warningDays }: WorkflowCertificateExpirationsProps) => {
  const { t } = useTranslation();
  const [firstCertificate] = certificates;

  if (!firstCertificate) {
    return <Typography.Text type="secondary">—</Typography.Text>;
  }

  const now = dayjs();
  const { validityNotAfter, isRevoked } = firstCertificate;
  const expiresAt = dayjs(validityNotAfter);
  const expiryDate = expiresAt.format("YYYY-MM-DD");
  const daysLeft = expiresAt.diff(now, "hour", true) / 24;
  const statusType = isRevoked || daysLeft <= 0 ? "danger" : daysLeft <= warningDays ? "warning" : "secondary";
  const status = isRevoked
    ? t("certificate.props.revoked")
    : daysLeft <= 0
      ? t("certificate.props.validity.expired")
      : daysLeft < 1
        ? t("certificate.props.validity.under_one_day")
        : t("certificate.props.validity.days_left", { count: Math.ceil(daysLeft) });

  return (
    <div className="flex flex-col items-start gap-0.5">
      <Link
        aria-label={`${t("workflow.props.certificate_expiry.view_certificates", { count: certificates.length })} (${expiryDate})`}
        className="inline-flex items-center gap-1 whitespace-nowrap text-foreground/85 tabular-nums transition-colors hover:text-primary focus-visible:text-primary"
        to={`/certificates?${new URLSearchParams({ workflow: workflowId })}`}
        onClick={(event) => event.stopPropagation()}
      >
        <time dateTime={validityNotAfter}>{expiryDate}</time>
        <IconChevronRight aria-hidden="true" size="0.9em" className="opacity-55" />
      </Link>
      <div className="flex flex-wrap items-center gap-x-1.5 text-xs/4">
        <Typography.Text className="text-xs!" type={statusType}>
          {status}
        </Typography.Text>
        {certificates.length > 1 && (
          <span className="whitespace-nowrap text-foreground/60">
            <span aria-hidden="true" className="me-1.5">
              ·
            </span>
            {t("workflow.props.certificate_expiry.certificate_count", { count: certificates.length })}
          </span>
        )}
      </div>
    </div>
  );
};

export default WorkflowCertificateExpirations;
