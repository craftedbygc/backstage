import {bundleAdminClient} from './bundle'
import {ADMIN_CLIENT_JS} from './client.generated'

test('client.generated.ts is up to date (run build:admin-ui)', () => {
  expect(ADMIN_CLIENT_JS).toBe(bundleAdminClient())
})
