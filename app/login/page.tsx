import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-raemy-gray-bg px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mb-3 flex items-center justify-center gap-2">
            <div className="h-2.5 w-2.5 rounded-full bg-raemy-green animate-pulse-dot" />
            <span className="text-xs font-medium uppercase tracking-[0.2em] text-raemy-navy/70">
              Raemy AI
            </span>
          </div>
          <h1 className="font-serif text-4xl text-raemy-navy">Raemy Health</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to your clinic dashboard.
          </p>
        </div>

        <LoginForm />

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Need an account? Contact your clinic administrator.
        </p>
      </div>
    </main>
  );
}
