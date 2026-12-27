export type SetupStatus = {
  text: string;
  error: boolean;
};

export function infoStatus(text: string): SetupStatus {
  return { text, error: false };
}

export function errorStatus(text: string): SetupStatus {
  return { text, error: true };
}
