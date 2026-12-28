import type { NextFunction, Request, Response } from "express";

export class MetricsRegistry {
  private readonly requestCounts = new Map<string, number>();
  private readonly durationSums = new Map<string, number>();
  private readonly authDenials = new Map<string, number>();
  private readonly startedAt = Date.now();

  middleware() {
    return (req: Request, res: Response, next: NextFunction) => {
      const start = process.hrtime.bigint();
      res.on("finish", () => {
        const elapsedMs = Number(process.hrtime.bigint() - start) / 1_000_000;
        const routePath = req.route?.path ? `${req.baseUrl}${req.route.path}` : req.path;
        const normalizedRoute = routePath.replace(/[a-f0-9-]{8,}/gi, ":id");
        const key = `${req.method}|${normalizedRoute}|${res.statusCode}`;

        this.requestCounts.set(key, (this.requestCounts.get(key) ?? 0) + 1);
        this.durationSums.set(key, (this.durationSums.get(key) ?? 0) + elapsedMs);

        if (res.statusCode === 401 || res.statusCode === 403) {
          const statusKey = String(res.statusCode);
          this.authDenials.set(statusKey, (this.authDenials.get(statusKey) ?? 0) + 1);
        }
      });
      next();
    };
  }

  renderPrometheus(): string {
    const lines: string[] = [
      "# HELP insurecore_http_requests_total Total HTTP requests handled by InsureCore API",
      "# TYPE insurecore_http_requests_total counter",
    ];

    for (const [key, count] of this.requestCounts.entries()) {
      const [method, route, status] = key.split("|");
      lines.push(
        `insurecore_http_requests_total{method="${method}",route="${route}",status="${status}"} ${count}`
      );
    }

    lines.push(
      "# HELP insurecore_http_request_duration_ms_sum Cumulative HTTP request duration in ms",
      "# TYPE insurecore_http_request_duration_ms_sum counter"
    );
    for (const [key, sum] of this.durationSums.entries()) {
      const [method, route, status] = key.split("|");
      lines.push(
        `insurecore_http_request_duration_ms_sum{method="${method}",route="${route}",status="${status}"} ${sum.toFixed(2)}`
      );
    }

    lines.push(
      "# HELP insurecore_auth_denials_total Total 401/403 authorization denials",
      "# TYPE insurecore_auth_denials_total counter"
    );
    for (const [status, count] of this.authDenials.entries()) {
      lines.push(`insurecore_auth_denials_total{status="${status}"} ${count}`);
    }

    const uptimeSec = Math.floor((Date.now() - this.startedAt) / 1000);
    lines.push(
      "# HELP insurecore_process_uptime_seconds API process uptime in seconds",
      "# TYPE insurecore_process_uptime_seconds gauge",
      `insurecore_process_uptime_seconds ${uptimeSec}`
    );

    return `${lines.join("\n")}\n`;
  }
}
