// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "./logger";

describe("logger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("routes info messages to console.info without throwing", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    expect(() => logger.info("service started")).not.toThrow();

    expect(infoSpy).toHaveBeenCalledWith("service started");
  });

  it("routes debug messages to console.debug", () => {
    const debugSpy = vi.spyOn(console, "debug").mockImplementation(() => {});

    logger.debug("cache miss");

    expect(debugSpy).toHaveBeenCalledWith("cache miss");
  });

  it("routes warn messages to console.warn", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    logger.warn("slow query");

    expect(warnSpy).toHaveBeenCalledWith("slow query");
  });

  it("routes error messages to console.error", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    logger.error("unhandled rejection");

    expect(errorSpy).toHaveBeenCalledWith("unhandled rejection");
  });

  it("passes optional metadata through unmodified", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    logger.error("payment failed", { cause: "card_declined" });

    expect(errorSpy).toHaveBeenCalledWith("payment failed", { cause: "card_declined" });
  });

  it("merges bound context into every call made by a child logger", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const requestLogger = logger.child({ requestId: "req-123" });

    requestLogger.info("handled request");

    expect(infoSpy).toHaveBeenCalledWith("handled request", { requestId: "req-123" });
  });

  it("merges child context with per-call metadata", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const requestLogger = logger.child({ requestId: "req-123" });

    requestLogger.error("query failed", { cause: "timeout" });

    expect(errorSpy).toHaveBeenCalledWith("query failed", {
      requestId: "req-123",
      cause: "timeout",
    });
  });

  it("accumulates context across nested child loggers", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const requestLogger = logger.child({ requestId: "req-123" });
    const userScopedLogger = requestLogger.child({ userId: "user-9" });

    userScopedLogger.warn("rate limit approaching");

    expect(warnSpy).toHaveBeenCalledWith("rate limit approaching", {
      requestId: "req-123",
      userId: "user-9",
    });
  });

  it("does not mutate the parent logger's bound context when a child logger is created", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const requestLogger = logger.child({ requestId: "req-456" });
    requestLogger.child({ userId: "user-1" });

    logger.info("root call unaffected by child creation");

    expect(infoSpy).toHaveBeenCalledWith("root call unaffected by child creation");
  });
});
