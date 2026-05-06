import { redirect } from "next/navigation";

// Root route just punts to /dashboard. Middleware decides if the user can
// actually see it (redirects to /login if not signed in).
export default function Home() {
  redirect("/dashboard");
}
