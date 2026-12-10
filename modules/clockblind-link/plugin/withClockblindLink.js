const { AndroidConfig, withInfoPlist } = require('expo/config-plugins');

const SERVICE_TYPE = '_clockblind._tcp';
const LOCAL_NETWORK_USAGE =
  'Clockblind uses your local network to connect phones to the game screen.';

// The app targets Android SDK 36, where INTERNET implicitly grants local
// network access. ACCESS_LOCAL_NETWORK is only declared and requested once
// the app targets SDK 37 (Android's guidance is not to add it before that).
const ANDROID_PERMISSIONS = [
  'android.permission.INTERNET',
  'android.permission.ACCESS_WIFI_STATE',
  'android.permission.CHANGE_WIFI_MULTICAST_STATE',
];

const withClockblindLink = (config) => {
  config = withInfoPlist(config, (cfg) => {
    cfg.modResults.NSLocalNetworkUsageDescription = LOCAL_NETWORK_USAGE;
    const services = cfg.modResults.NSBonjourServices ?? [];
    if (!services.includes(SERVICE_TYPE)) {
      services.push(SERVICE_TYPE);
    }
    cfg.modResults.NSBonjourServices = services;
    return cfg;
  });
  return AndroidConfig.Permissions.withPermissions(config, ANDROID_PERMISSIONS);
};

module.exports = withClockblindLink;
