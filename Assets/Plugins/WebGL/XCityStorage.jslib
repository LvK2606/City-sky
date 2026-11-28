mergeInto(LibraryManager.library, {
  $XCityStorage__deps: ["$FS"],
  $XCityStorage: {
    syncing: false,
    pending: false,

    flush: function () {
      if (XCityStorage.syncing || !XCityStorage.pending) return;
      XCityStorage.syncing = true;
      XCityStorage.pending = false;

      function finish(error) {
        XCityStorage.syncing = false;
        if (error) {
          XCityStorage.pending = true;
          console.warn("Could not persist XCity saves in IndexedDB.", error);
          Module.canvas.dispatchEvent(new CustomEvent("xcity-storage-error"));
          return;
        }

        Module.canvas.dispatchEvent(new CustomEvent("xcity-storage-synced"));
        XCityStorage.flush();
      }

      try {
        FS.syncfs(false, finish);
      } catch (error) {
        finish(error);
      }
    }
  },

  XCitySyncPersistentData__deps: ["$XCityStorage"],
  XCitySyncPersistentData: function () {
    XCityStorage.pending = true;
    XCityStorage.flush();
  },

  XCityRenameSave__deps: ["$FS"],
  XCityRenameSave: function (source, destination) {
    try {
      FS.rename(UTF8ToString(source), UTF8ToString(destination));
      return 0;
    } catch (error) {
      console.warn("Could not replace the XCity save.", error);
      return 1;
    }
  }
});
