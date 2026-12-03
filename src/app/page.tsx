import "@openuidev/react-ui/styles/index.css";
import "./apple.css";
import "./chat.css";
import "./stage.css";

import ChatApp from "@/components/chat/chat-app";

export const dynamic = "force-dynamic";

export default function Page() {
  return <ChatApp />;
}
