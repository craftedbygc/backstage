// `yarn workspace @unseenco/backstage-server run build:admin-ui`
import {writeAdminClient} from '../src/adminUi/bundle'
import {writePageFont} from '../src/pageFont'

writeAdminClient()
writePageFont()
