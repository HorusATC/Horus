import { downloadBlob } from "./downloadBlob";

describe("downloadBlob", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    jest.restoreAllMocks();
  });

  it("sets the download attribute to the given filename", () => {
    const click = jest.fn();
    const appendChild = jest
      .spyOn(document.body, "appendChild")
      .mockImplementation((node) => node);
    const removeChild = jest
      .spyOn(document.body, "removeChild")
      .mockImplementation((node) => node);
    const createElement = jest
      .spyOn(document, "createElement")
      .mockImplementation(() => {
        const anchor = {
          href: "",
          download: "",
          click,
        } as unknown as HTMLAnchorElement;
        return anchor;
      });
    URL.createObjectURL = jest.fn(() => "blob:mock");
    URL.revokeObjectURL = jest.fn();

    downloadBlob(new Blob(["x"]), "file.csv");

    expect(createElement).toHaveBeenCalledWith("a");
    const appended = appendChild.mock.calls[0]?.[0] as HTMLAnchorElement;
    expect(appended.download).toBe("file.csv");
    expect(appended.href).toBe("blob:mock");
    expect(click).toHaveBeenCalledTimes(1);
    expect(removeChild).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock");
  });

  it("clicks the temporary anchor", () => {
    const click = jest.fn();
    jest.spyOn(document.body, "appendChild").mockImplementation((node) => node);
    jest.spyOn(document.body, "removeChild").mockImplementation((node) => node);
    jest.spyOn(document, "createElement").mockReturnValue({
      href: "",
      download: "",
      click,
    } as unknown as HTMLAnchorElement);
    URL.createObjectURL = jest.fn(() => "blob:mock");
    URL.revokeObjectURL = jest.fn();

    downloadBlob(new Blob(["y"]), "events.jsonl");

    expect(click).toHaveBeenCalledTimes(1);
  });

  it("removes the anchor and revokes the object URL", () => {
    const anchor = {
      href: "",
      download: "",
      click: jest.fn(),
    } as unknown as HTMLAnchorElement;
    const appendChild = jest
      .spyOn(document.body, "appendChild")
      .mockImplementation((node) => node);
    const removeChild = jest
      .spyOn(document.body, "removeChild")
      .mockImplementation((node) => node);
    jest.spyOn(document, "createElement").mockReturnValue(anchor);
    URL.createObjectURL = jest.fn(() => "blob:temp");
    URL.revokeObjectURL = jest.fn();

    downloadBlob(new Blob(["z"]), "tracks.csv");

    expect(appendChild).toHaveBeenCalledWith(anchor);
    expect(removeChild).toHaveBeenCalledWith(anchor);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:temp");
  });
});
