import { useTranslation } from "react-i18next";
import { IconDownload } from "@tabler/icons-react";
import { Button, Form, Input, Tag } from "antd";
import dayjs from "dayjs";

import CopyableInput from "@/components/CopyableInput";
import { type CertificateModel } from "@/domain/certificate";

import CertificateDownloadModal from "./CertificateDownloadModal";

export interface CertificateDetailProps {
  className?: string;
  style?: React.CSSProperties;
  data: CertificateModel;
}

const CertificateDetail = ({ data, ...props }: CertificateDetailProps) => {
  const { t } = useTranslation();

  return (
    <div {...props}>
      <Form layout="vertical">
        <Form.Item label={t("certificate.props.subject_name")}>
          <Input value={data.subjectName} variant="filled" placeholder="" />
        </Form.Item>

        <Form.Item label={t("certificate.props.subject_alt_names")}>
          {data.subjectAltNames ? (
            <div className="flex flex-wrap gap-1">
              {data.subjectAltNames.split(";").map((name, index) => (
                <Tag key={`${name}_${index}`}>{name}</Tag>
              ))}
            </div>
          ) : (
            <span>—</span>
          )}
        </Form.Item>

        <Form.Item label={t("certificate.props.issuer_name")}>
          <Input value={`${data.issuerName}`} variant="filled" placeholder="" />
        </Form.Item>

        <Form.Item label={t("certificate.props.issuer_org")}>
          <Input value={`${data.issuerOrg}`} variant="filled" placeholder="" />
        </Form.Item>

        <Form.Item label={t("certificate.props.validity")}>
          <Input
            value={`${dayjs(data.validityNotBefore).format("YYYY-MM-DD HH:mm:ss")} ~ ${dayjs(data.validityNotAfter).format("YYYY-MM-DD HH:mm:ss")}`}
            variant="filled"
            placeholder=""
            suffix={data.isRevoked ? <Tag color="error">{t("certificate.props.revoked")}</Tag> : <></>}
          />
        </Form.Item>

        <Form.Item label={t("certificate.props.serial_number")}>
          <Input value={data.serialNumber} variant="filled" placeholder="" />
        </Form.Item>

        <Form.Item label={t("certificate.props.key_algorithm")}>
          <Input value={data.keyAlgorithm} variant="filled" placeholder="" />
        </Form.Item>

        <Form.Item label={t("certificate.props.certificate")}>
          <CopyableInput.TextArea autoSize={{ minRows: 3, maxRows: 10 }} value={data.certificate} variant="filled" />
        </Form.Item>

        <Form.Item label={t("certificate.props.private_key")}>
          <CopyableInput.TextArea autoSize={{ minRows: 3, maxRows: 10 }} value={data.privateKey} variant="filled" />
        </Form.Item>
      </Form>

      <div className="flex items-center justify-end">
        <CertificateDownloadModal
          data={data}
          popupTrigger={
            <Button icon={<IconDownload size="1.25em" />} type="primary">
              {t("common.button.download")}
            </Button>
          }
        />
      </div>
    </div>
  );
};

export default CertificateDetail;
