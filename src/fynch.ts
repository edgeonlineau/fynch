import './listeners/clicks';
import './listeners/scroll/scroll-listener';
import './listeners/forms';
import './listeners/chats';
import './listeners/bookings';
import { installGlobalApi } from './api/install-global';

installGlobalApi();

export { fynch } from './api/command';
export type { TrackParams } from './api/track';
export type { FynchEventAction } from './utilities/constants';
