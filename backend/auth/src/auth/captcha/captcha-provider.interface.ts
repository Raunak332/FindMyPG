export interface CaptchaVerifyResult {
  success: boolean;
}

export interface CaptchaProvider {
  verify(token: string, remoteIp?: string): Promise<CaptchaVerifyResult>;
}
