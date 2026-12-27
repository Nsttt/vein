#import <VeinSpec/VeinSpec.h>

/// What React Native calls. It only hands everything on to Phone.swift, since Swift cannot be called from C++.
@interface VeinModule : NativeVeinSpecBase <NativeVeinSpec>
@end
