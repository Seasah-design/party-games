package io.github.seasah_design.sahra;

import android.app.Application;

/** Holds the two pages, so that the room outlives the activity. */
public class App extends Application {
    private Pages pages;

    Pages pages() {
        if (pages == null) pages = new Pages(this);
        return pages;
    }

    void closePages() {
        if (pages != null) pages.destroy();
        pages = null;
    }
}
