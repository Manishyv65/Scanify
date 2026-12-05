package com.scanify.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    // Local custom plugin (not a separate npm package) — must be registered
    // explicitly before super.onCreate() per Capacitor's documented pattern
    // for embedded native plugins.
    registerPlugin(PlayBillingPlugin.class);
    super.onCreate(savedInstanceState);
  }
}
