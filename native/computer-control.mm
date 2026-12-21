#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>
#import <AVFoundation/AVFoundation.h>
#include <node_api.h>

static napi_value MakeBoolean(napi_env env, bool value) {
  napi_value result;
  napi_get_boolean(env, value, &result);
  return result;
}

static napi_value Snapshot(napi_env env, napi_callback_info) {
  napi_value result;
  napi_create_object(env, &result);
  napi_set_named_property(env, result, "microphone", MakeBoolean(env,
    [AVCaptureDevice authorizationStatusForMediaType:AVMediaTypeAudio] == AVAuthorizationStatusAuthorized));
  napi_set_named_property(env, result, "screenRecording", MakeBoolean(env, CGPreflightScreenCaptureAccess()));
  napi_set_named_property(env, result, "accessibility", MakeBoolean(env, AXIsProcessTrusted()));
  napi_set_named_property(env, result, "inputMonitoring", MakeBoolean(env, CGPreflightListenEventAccess()));
  return result;
}

static napi_value RequestScreenRecording(napi_env env, napi_callback_info) {
  napi_value result;
  napi_get_boolean(env, CGRequestScreenCaptureAccess(), &result);
  return result;
}

static napi_value Initialize(napi_env env, napi_value exports) {
  napi_property_descriptor properties[] = {
    {"snapshot", nullptr, Snapshot, nullptr, nullptr, nullptr, napi_default, nullptr},
    {"requestScreenRecording", nullptr, RequestScreenRecording, nullptr, nullptr, nullptr, napi_default, nullptr},
  };
  napi_define_properties(env, exports, 2, properties);
  return exports;
}

NAPI_MODULE(NODE_GYP_MODULE_NAME, Initialize)
