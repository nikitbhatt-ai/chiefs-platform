import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardPage() {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle>Welcome to Raemy Health</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          The dashboard is wired up. Replace this placeholder with your real
          KPIs, queues, and charts as they’re built.
        </CardContent>
      </Card>
    </div>
  );
}
