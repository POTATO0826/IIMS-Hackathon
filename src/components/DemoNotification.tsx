interface DemoNotificationProps {
  onOpen: () => void;
  onDismiss: () => void;
}

export function DemoNotification({ onOpen, onDismiss }: DemoNotificationProps) {
  return (
    <aside className="fp-demo-notification" aria-label="New Finch alert">
      <button type="button" className="fp-notification-main" onClick={onOpen}>
        <span className="fp-notification-avatar">CF</span>
        <span>
          <small>Chitwan farm group · now</small>
          <strong>Abnormal raised-edge behaviour</strong>
          <em>Repeated detections over 57 minutes · tap to review</em>
        </span>
      </button>
      <button type="button" className="fp-notification-close" onClick={onDismiss} aria-label="Dismiss alert">×</button>
    </aside>
  );
}
