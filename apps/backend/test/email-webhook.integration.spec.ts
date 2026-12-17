import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  mock,
  setDefaultTimeout,
} from 'bun:test';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { applyBunAuthMocks } from './helpers/auth-mocks';
import { getGraphqlTestContext } from './helpers/graphql-test-context';

applyBunAuthMocks(mock.module);
setDefaultTimeout(20_000);

const PATH = '/webhooks/scaleway-tem';

describe('Scaleway TEM webhook endpoint', () => {
  let app: INestApplication;
  const previousTopic = process.env.TEM_WEBHOOK_TOPIC_ARN;

  beforeAll(async () => {
    ({ app } = await getGraphqlTestContext());
  });

  afterAll(() => {
    if (previousTopic === undefined) delete process.env.TEM_WEBHOOK_TOPIC_ARN;
    else process.env.TEM_WEBHOOK_TOPIC_ARN = previousTopic;
  });

  it('does not exist without a configured topic', async () => {
    delete process.env.TEM_WEBHOOK_TOPIC_ARN;
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set('Content-Type', 'text/plain; charset=UTF-8')
      .send('{}');
    expect(response.status).toBe(404);
  });

  it('is reachable anonymously and reads the text/plain body SNS sends', async () => {
    process.env.TEM_WEBHOOK_TOPIC_ARN = 'arn:scw:sns:fr-par:project-1:tem';
    const message = {
      Type: 'Notification',
      MessageId: 'm-1',
      TopicArn: 'arn:scw:sns:fr-par:project-1:other-topic',
      Message: '{}',
      Timestamp: '2026-12-16T08:00:00.000Z',
      SignatureVersion: '2',
      Signature: 'AAAA',
      SigningCertURL: 'https://sns.mnq.fr-par.scaleway.com/cert.pem',
    };
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set('Content-Type', 'text/plain; charset=UTF-8')
      .send(JSON.stringify(message));
    // 403 for the topic proves the body was parsed and no auth guard answered first.
    expect(response.status).toBe(403);
    expect(response.body.message).toBe('Unexpected topic');
  });

  it('rejects a body that is not an SNS message', async () => {
    process.env.TEM_WEBHOOK_TOPIC_ARN = 'arn:scw:sns:fr-par:project-1:tem';
    const response = await request(app.getHttpServer())
      .post(PATH)
      .set('Content-Type', 'text/plain')
      .send('not json');
    expect(response.status).toBe(400);
  });
});
