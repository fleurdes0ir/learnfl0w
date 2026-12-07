import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AsyncState } from "@/components/AsyncState";
import { ApiError } from "@/lib/api/client";

describe("AsyncState", () => {
  it("renders loading state", () => {
    render(
      <AsyncState loading={true}>
        <div>Konten</div>
      </AsyncState>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Memuat data...");
    expect(screen.queryByText("Konten")).not.toBeInTheDocument();
  });

  it("renders empty state", () => {
    render(
      <AsyncState loading={false} isEmpty={true} emptyTitle="Belum ada roadmap">
        <div>Konten</div>
      </AsyncState>,
    );
    expect(screen.getByText("Belum ada roadmap")).toBeInTheDocument();
    expect(screen.queryByText("Konten")).not.toBeInTheDocument();
  });

  it("renders RFC 7807 ApiError details and retry button", () => {
    const onRetry = vi.fn();
    const err = new ApiError(422, {
      type: "about:blank",
      title: "Validasi gagal",
      status: 422,
      detail: "Data tidak lengkap",
      errors: [{ field: "semester", message: "Harus antara 1 sampai 8" }],
    });

    render(
      <AsyncState loading={false} error={err} onRetry={onRetry}>
        <div>Konten</div>
      </AsyncState>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Validasi gagal");
    expect(screen.getByText("Data tidak lengkap")).toBeInTheDocument();
    expect(screen.getByText("semester: Harus antara 1 sampai 8")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders children on success", () => {
    render(
      <AsyncState loading={false}>
        <div>Konten berhasil dimuat</div>
      </AsyncState>,
    );
    expect(screen.getByText("Konten berhasil dimuat")).toBeInTheDocument();
  });
});
