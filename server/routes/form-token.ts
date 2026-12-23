// GET /api/form-token: a token for the form, fetched when it opens; no Redis
// ([ADR 0007](../../docs/adr/0007-no-captcha.md)).
import type { FormToken } from '../../shared/api.ts';
import { issueToken } from '../form-token.ts';
import { json, PRIVATE } from '../http.ts';
import type { Settings } from '../settings.ts';

export function formToken(_request: Request, settings: Settings, now: number): Response {
    return json({ token: issueToken(settings.formKey, now) } satisfies FormToken, 200, PRIVATE);
}
