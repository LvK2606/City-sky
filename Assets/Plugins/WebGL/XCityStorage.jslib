mergeInto(LibraryManager.library, {
  XCityFlushStorage__deps: ['$FS'],
  XCityFlushStorage: function () {
    // Serialize IndexedDB syncs; preserve the most recent write if one is in flight.
    if (Module.xcitySyncBusy) { Module.xcitySyncAgain = true; return; }
    function flush() {
      Module.xcitySyncBusy = true;
      Module.xcitySyncAgain = false;
      FS.syncfs(false, function (error) {
        Module.xcitySyncBusy = false;
        if (error) console.error('XCity IndexedDB save failed:', error);
        if (Module.xcitySyncAgain) flush();
      });
    }
    flush();
  }
});
