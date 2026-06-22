type Props = {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
};

export function WechatSettingsDialog({ open }: Props) {
  if (!open) return null;
  return null;
}
