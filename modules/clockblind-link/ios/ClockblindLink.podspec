Pod::Spec.new do |s|
  s.name           = 'ClockblindLink'
  s.version        = '1.0.0'
  s.summary        = 'Bonjour discovery and TCP messaging for Clockblind Stage'
  s.description    = 'Finds Stage hosts on the local network and exchanges newline-delimited frames, stamped on the touch-timestamp clock.'
  s.author         = ''
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  # Swift/Objective-C compatibility
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
