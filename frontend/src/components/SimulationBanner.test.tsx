import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SimulationBanner } from "@/components/SimulationBanner";

describe("SimulationBanner", () => {
  const originalEnv = process.env.NEXT_PUBLIC_USE_MOCKS;

  afterEach(() => {
    process.env.NEXT_PUBLIC_USE_MOCKS = originalEnv;
  });

  it("renders nothing when NEXT_PUBLIC_USE_MOCKS is not true", () => {
    process.env.NEXT_PUBLIC_USE_MOCKS = "false";
    const { container } = render(<SimulationBanner />);
    expect(container.firstChild).toBeNull();
  });

  it("renders Mode Simulasi banner when NEXT_PUBLIC_USE_MOCKS is true", () => {
    process.env.NEXT_PUBLIC_USE_MOCKS = "true";
    render(<SimulationBanner />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Mode Simulasi")).toBeInTheDocument();
  });
});
