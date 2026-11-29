import userEvent from "@testing-library/user-event";

/**
 * Focus then blur an input with no edit — for asserting display-only values
 * do not flow into save / POST paths.
 */
export async function blurUntouched(input: HTMLElement): Promise<void> {
  const user = userEvent.setup();
  await user.click(input);
  await user.tab();
}

/** Assert none of the given jest mocks were called (no commit / save / POST). */
export function expectNothingCommitted(...spies: jest.Mock[]): void {
  for (const spy of spies) {
    expect(spy).not.toHaveBeenCalled();
  }
}
