import { HttpModule } from '@nestjs/axios';
import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import nock from 'nock';
import { resetEnvCache } from '../../common/config/env.schema';
import { WhatsAppCloudOtpProvider } from './whatsapp-cloud.provider';

const BASE_ENV = {
  DATABASE_URL: 'postgresql://x@localhost/x',
  INTERNAL_SERVICE_KEY: 'k',
  JWT_SECRET: 'j'.repeat(32),
  OTP_HMAC_SECRET: 'o'.repeat(32),
  SMS_PROVIDER: 'whatsapp',
  WHATSAPP_ACCESS_TOKEN: 'test-token',
  WHATSAPP_PHONE_NUMBER_ID: '1234567890',
  WHATSAPP_OTP_TEMPLATE_NAME: 'login_otp',
  WHATSAPP_OTP_TEMPLATE_LANGUAGE: 'en',
  WHATSAPP_API_VERSION: 'v25.0',
};

describe('WhatsAppCloudOtpProvider', () => {
  const savedEnv = process.env;
  let provider: WhatsAppCloudOtpProvider;

  beforeEach(async () => {
    process.env = { ...savedEnv, ...BASE_ENV };
    resetEnvCache();
    const moduleRef = await Test.createTestingModule({
      imports: [HttpModule],
      providers: [WhatsAppCloudOtpProvider],
    }).compile();
    provider = moduleRef.get(WhatsAppCloudOtpProvider);
    nock.disableNetConnect();
  });

  afterEach(() => {
    nock.cleanAll();
    nock.enableNetConnect();
    process.env = savedEnv;
    resetEnvCache();
  });

  it('sends the copy-code authentication template with the OTP in body and button', async () => {
    let sentBody: unknown;
    const scope = nock('https://graph.facebook.com', {
      reqheaders: { authorization: 'Bearer test-token' },
    })
      .post('/v25.0/1234567890/messages', (body) => {
        sentBody = body;
        return true;
      })
      .reply(200, { messages: [{ id: 'wamid.X' }] });

    await provider.sendOtp('+919876543210', '482913');

    expect(scope.isDone()).toBe(true);
    expect(sentBody).toEqual({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '919876543210',
      type: 'template',
      template: {
        name: 'login_otp',
        language: { code: 'en' },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: '482913' }] },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: '482913' }],
          },
        ],
      },
    });
  });

  it('maps a Meta API error to 503', async () => {
    nock('https://graph.facebook.com')
      .post('/v25.0/1234567890/messages')
      .reply(400, { error: { message: 'Template not found', code: 132001 } });

    await expect(provider.sendOtp('+919876543210', '482913')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('refuses to send when credentials are missing', async () => {
    process.env = { ...savedEnv, ...BASE_ENV, SMS_PROVIDER: 'mock', WHATSAPP_ACCESS_TOKEN: '' };
    resetEnvCache();
    await expect(provider.sendOtp('+919876543210', '482913')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
