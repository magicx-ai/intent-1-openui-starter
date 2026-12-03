import "@openuidev/react-ui/styles/index.css";
import "./components.css";
import "./chat.css";
import "./stage.css";

import ChatApp from "@/components/chat/chat-app";
import { hasModelKey } from "@/lib/generate-ui";

export const dynamic = "force-dynamic";

// Rendered on the server, where .env is: the page is told whether a model key is set, never the
// key itself.
export default function Page() {
  return <ChatApp modelKey={hasModelKey()} />;
}
