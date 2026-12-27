// The screens. app/android opens each in an activity, and app/phone/ios in a view controller, by these names.
import { AppRegistry } from 'react-native';
import { Join } from './src/Join';
import { Log } from './src/Log';
import { Main } from './src/Main';
import { Network } from './src/Network';

AppRegistry.registerComponent('Main', () => Main);
AppRegistry.registerComponent('Network', () => Network);
AppRegistry.registerComponent('Join', () => Join);
AppRegistry.registerComponent('Log', () => Log);
