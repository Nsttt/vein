#import "VeinModule.h"
#import <UIKit/UIKit.h>
#import "Vein-Swift.h"

@implementation VeinModule {
  VeinPhone *_phone;
}

+ (NSString *)moduleName { return @"Vein"; }

- (instancetype)init {
  if (self = [super init]) {
    _phone = [VeinPhone new];
    __weak VeinModule *me = self;
    [_phone hearInvites:^{ [me emitOnInvite]; }];
  }
  return self;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:(const facebook::react::ObjCTurboModule::InitParams &)params {
  return std::make_shared<facebook::react::NativeVeinSpecJSI>(params);
}

- (void)look:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject { [_phone look:^(NSDictionary *l) { resolve(l); }]; }
- (void)run:(NSArray *)words resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject { [_phone run:words then:^(NSDictionary *a) { resolve(a); }]; }
- (void)allow:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject { [_phone allow:^(BOOL yes) { resolve(@(yes)); }]; }
- (void)begin:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject { [_phone begin:^{ resolve(nil); }]; }
- (void)end:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject { [_phone end:^{ resolve(nil); }]; }
- (void)open:(NSString *)screen id:(NSString *)identifier { [_phone open:screen id:identifier]; }
- (void)takeInvite:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject { [_phone takeInvite:^(NSString *t) { resolve(t); }]; }
- (void)copy:(NSString *)text { [_phone copy:text]; }
- (void)readLog:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject { [_phone readLog:^(NSString *t) { resolve(t); }]; }

@end
