import { Writable } from 'node:stream';
import { pino } from 'pino';
import { describe, expect, it } from 'vitest';
import { redact } from '../src/logger.ts';

describe('logger', () => {
  it('never writes the sign-in token to the logs', () => {
    let output = '';
    const stream = new Writable({
      write(chunk, _encoding, done) {
        output += chunk.toString();
        done();
      },
    });

    const log = pino({ redact }, stream);
    log.info(
      { req: { headers: { authorization: 'Bearer secret.token.here', host: 'localhost' } } },
      'request completed',
    );

    expect(output).not.toContain('secret.token.here');
    expect(output).toContain('[redacted]');
    expect(output).toContain('localhost'); // other headers are still logged
  });
});
