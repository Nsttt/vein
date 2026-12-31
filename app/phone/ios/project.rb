# Describes the project for Xcode. The Podfile runs it, so `pod install` makes Vein.xcodeproj anew each time: change it here, not in Xcode.
require "xcodeproj"

here = __dir__
ios = "17.4" # The oldest one that Blood builds for.
version = File.read(File.join(here, "../../../node/package.blood"))[/version: "(.*)"/, 1].split("-")[0]
major, minor, patch = version.split(".").map(&:to_i)

project = Xcodeproj::Project.new(File.join(here, "Vein.xcodeproj"))
shared = {
  "SWIFT_VERSION" => "5.0", "TARGETED_DEVICE_FAMILY" => "1,2", "IPHONEOS_DEPLOYMENT_TARGET" => ios, "ARCHS" => "arm64", "GENERATE_INFOPLIST_FILE" => "NO",
  "MARKETING_VERSION" => version, "CURRENT_PROJECT_VERSION" => (major * 1_000_000 + minor * 1000 + patch).to_s, "CODE_SIGN_STYLE" => "Automatic",
  # The scripts of a build write beside the project.
  "ENABLE_USER_SCRIPT_SANDBOXING" => "NO", "SWIFT_OBJC_BRIDGING_HEADER" => "Shared/vein.h",
  "LIBRARY_SEARCH_PATHS" => ["$(inherited)", "$(SRCROOT)/../../../out/ios/$(PLATFORM_NAME)"], "OTHER_LDFLAGS" => ["$(inherited)", "-lvein"]
}

add = lambda do |target, folder|
  group = project.main_group[folder] || project.main_group.new_group(folder, folder)
  Dir.children(File.join(here, folder)).sort.each do |name|
    next if name.start_with?(".")
    file = group.files.find { |f| f.path == name } || group.new_file(name)
    case name
    when /\.(swift|mm)$/ then target.source_build_phase.add_file_reference(file)
    when /\.(xcassets|xcprivacy)$/ then target.resources_build_phase.add_file_reference(file)
    end
  end
end

common = project.main_group.new_file("../../../packaging/aorta")
tunnel = project.new_target(:app_extension, "Tunnel", :ios, ios)
app = project.new_target(:application, "Vein", :ios, ios)
{ tunnel => "vein.app.tunnel", app => "vein.app" }.each do |target, id|
  folder = target.name
  target.build_configurations.each do |c|
    c.build_settings.merge!(shared, "PRODUCT_BUNDLE_IDENTIFIER" => id, "INFOPLIST_FILE" => "#{folder}/Info.plist", "CODE_SIGN_ENTITLEMENTS" => "#{folder}/#{folder}.entitlements")
  end
  add.call(target, folder)
  add.call(target, "Shared")
  target.resources_build_phase.add_file_reference(common)
  target.add_system_framework("NetworkExtension")
end
app.build_configurations.each { |c| c.build_settings["ASSETCATALOG_COMPILER_APPICON_NAME"] = "Icon" }
tunnel.build_configurations.each { |c| c.build_settings["APPLICATION_EXTENSION_API_ONLY"] = "YES" }

app.add_dependency(tunnel)
embed = app.new_copy_files_build_phase("Tunnel")
embed.symbol_dst_subfolder_spec = :plug_ins
embed.add_file_reference(tunnel.product_reference).settings = { "ATTRIBUTES" => ["RemoveHeadersOnCopy"] }

bundle = app.new_shell_script_build_phase("The screens")
bundle.always_out_of_date = "1"
bundle.shell_script = <<~'SH'
  set -e
  export PROJECT_ROOT="$SRCROOT/.." ENTRY_FILE="index.js"
  /bin/sh -c "\"$REACT_NATIVE_PATH/scripts/xcode/with-environment.sh\" \"$REACT_NATIVE_PATH/scripts/react-native-xcode.sh\""
SH

test = project.new_target(:ui_test_bundle, "Test", :ios, ios)
test.add_dependency(app)
add.call(test, "Test")
test.build_configurations.each do |c|
  c.build_settings.merge!("SWIFT_VERSION" => "5.0", "ARCHS" => "arm64", "GENERATE_INFOPLIST_FILE" => "YES", "PRODUCT_BUNDLE_IDENTIFIER" => "vein.app.test", "TEST_TARGET_NAME" => "Vein",
    "IPHONEOS_DEPLOYMENT_TARGET" => ios)
end

project.save
scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(app, test)
scheme.save_as(project.path, "Vein")
