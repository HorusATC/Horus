import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DisplayRangeSetting from "@/components/displayRangeSetting";
import { DisplayRangeProvider } from "@/context/displayRangeContext";

describe("DisplayRangeSetting", () => {
  it("commits a valid range on blur and updates Current label and progress bar", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DisplayRangeProvider>
        <DisplayRangeSetting />
      </DisplayRangeProvider>
    );
    const input = screen.getByLabelText(/DISPLAY RANGE/);
    const bar = container.querySelector(".bg-atc-accent") as HTMLElement;
    const widthBefore = bar.style.width;
    expect(screen.getByText(/Current: 400km/)).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "250");
    await user.tab();
    expect(screen.getByText(/Current: 250km/)).toBeInTheDocument();
    const expectedWidth = `${((250 - 10) / (4000 - 10)) * 100}%`;
    expect(bar.style.width).toBe(expectedWidth);
    expect(bar.style.width).not.toBe(widthBefore);
  });

  it("shows aria-invalid for out-of-range input without updating Current or bar", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <DisplayRangeProvider>
        <DisplayRangeSetting />
      </DisplayRangeProvider>
    );
    const input = screen.getByLabelText(/DISPLAY RANGE/);
    const bar = container.querySelector(".bg-atc-accent") as HTMLElement;
    const widthBefore = bar.style.width;
    await user.clear(input);
    await user.type(input, "5");
    await user.tab();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/Current: 400km/)).toBeInTheDocument();
    expect(bar.style.width).toBe(widthBefore);
  });

  it("renders the range error full width below the input row and links it with aria-describedby", async () => {
    const user = userEvent.setup();
    render(
      <DisplayRangeProvider>
        <DisplayRangeSetting />
      </DisplayRangeProvider>
    );
    const input = screen.getByLabelText(/DISPLAY RANGE/);
    await user.clear(input);
    await user.type(input, "5");
    await user.tab();
    const alert = screen.getByRole("alert");
    expect(alert.className).toMatch(/\bw-full\b/);
    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(alert).toHaveAttribute("id", describedBy);
  });
});
