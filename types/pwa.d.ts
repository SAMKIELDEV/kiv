interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface Window {
  canInstallPWA?: boolean;
  triggerPWAInstall?: () => void;
}

interface Navigator {
  standalone?: boolean;
}
