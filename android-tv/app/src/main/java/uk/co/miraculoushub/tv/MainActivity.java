package uk.co.miraculoushub.tv;

import android.app.Activity;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import com.bumptech.glide.Glide;
import com.bumptech.glide.load.resource.drawable.DrawableTransitionOptions;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.firestore.DocumentSnapshot;
import com.google.firebase.firestore.Query;
import com.google.firebase.firestore.Source;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Locale;

/**
 * MiraculousHub TV home. Every size is expressed in 1920x1080 design pixels and scaled to the
 * real screen, so the layout looks the same on 720p, 1080p and 4K TVs whatever density they report.
 */
public class MainActivity extends Activity {
  private static final String HOST = "https://video.miraculoushub.co.uk";
  private static final String CATALOG = "https://upload.miraculoushub.co.uk/catalog";
  private static final String POSTER = "https://miraculoushub.co.uk/main-season7-poster.png";

  // Design tokens (match the website's premium dark theme)
  private static final int BG = 0xff06140e, SURFACE = 0xff0d1f17, SURFACE2 = 0xff14291e;
  private static final int ACCENT = 0xffd7263d, ACCENT2 = 0xffff6b6b, PURPLE = 0xff1f9d6b;
  private static final int TXT = 0xfff0f0f8, MUTED = 0xff9a9ab8, DIM = 0xff6a6a86;
  private static final int MARGIN = 96, GAP = 28, COLS = 4;
  private static final int GOLD = 0xffffd27a, BERRY = 0xff2a0f1c;

  private interface HistoryDone { void run(ArrayList<JSONObject> items, boolean ok); }

  private final Handler handler = new Handler(Looper.getMainLooper());
  private final ArrayList<JSONObject> bundled = new ArrayList<>(), episodes = new ArrayList<>(), trailers = new ArrayList<>();
  private final ArrayList<JSONObject> timers = new ArrayList<>();
  private final ArrayList<TextView> timerClocks = new ArrayList<>();
  private final HashMap<String, View> navTabs = new HashMap<>();
  private LinearLayout content;
  private ScrollView mainScroll;
  private View primaryFocus;
  private String page = "Home", selectedAnime = "";
  private int selectedSeason = 7, selectedBatch = 1;
  private boolean updating = false;
  private String catalogError = "", lastSig = null;
  private long lastUpdateCheck = 0, lastLibrarySync = 0;
  private float scale = 1f;
  private final Runnable liveRefresh = new Runnable() {
    @Override public void run() { refresh(); handler.postDelayed(this, 120000); }
  };

  // ───────────────────────── lifecycle ─────────────────────────
  private final Runnable clockTick = new Runnable() {
    @Override public void run() {
      for (TextView c : timerClocks) c.setText(countdown(String.valueOf(c.getTag())));
      handler.postDelayed(this, 1000);
    }
  };

  @Override public void onCreate(Bundle saved) {
    super.onCreate(saved);
    android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
    scale = Math.max(dm.widthPixels, dm.heightPixels) / 1920f;
    immersive();
    loadBundled();
    showSplash();
  }

  @Override protected void onResume() {
    super.onResume();
    immersive();
    AppUpdater.onResume(this);
    if (System.currentTimeMillis() - lastUpdateCheck > 15 * 60 * 1000) checkAppUpdates();
    handler.removeCallbacks(liveRefresh);
    handler.postDelayed(liveRefresh, 120000);
    if (content != null && System.currentTimeMillis() - lastLibrarySync > 120000) refresh();
    if ("Continue".equals(page) && content != null) render(false);
  }

  @Override protected void onPause() { handler.removeCallbacks(liveRefresh); handler.removeCallbacks(clockTick); super.onPause(); }

  @Override public void onBackPressed() {
    if ("Anime".equals(page) && !selectedAnime.isEmpty()) { selectedAnime = ""; render(false); }
    else if (!"Home".equals(page)) { page = "Home"; render(true); }
    else super.onBackPressed();
  }

  private void checkAppUpdates() { lastUpdateCheck = System.currentTimeMillis(); AppUpdater.check(this, false); }

  private void immersive() {
    getWindow().getDecorView().setSystemUiVisibility(
      View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
      | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
  }

  // ───────────────────────── view helpers ─────────────────────────
  private int u(float n) { return Math.max(1, Math.round(n * scale)); }

  /** style: 0 regular, 1 medium, 2 bold, 3 black */
  private TextView text(String val, float size, int color, int style) {
    TextView v = new TextView(this);
    v.setText(val);
    v.setTextSize(TypedValue.COMPLEX_UNIT_PX, u(size));
    v.setTextColor(color);
    v.setIncludeFontPadding(false);
    if (style == 1) v.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
    else if (style == 2) v.setTypeface(Typeface.DEFAULT_BOLD);
    else if (style == 3) v.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
    return v;
  }

  private LinearLayout vertical() {
    LinearLayout v = new LinearLayout(this);
    v.setOrientation(LinearLayout.VERTICAL);
    v.setClipChildren(false);
    v.setClipToPadding(false);
    return v;
  }

  private LinearLayout horizontal() {
    LinearLayout v = new LinearLayout(this);
    v.setOrientation(LinearLayout.HORIZONTAL);
    v.setClipChildren(false);
    v.setClipToPadding(false);
    return v;
  }

  private void space(LinearLayout parent, float n) { parent.addView(new View(this), new LinearLayout.LayoutParams(1, u(n))); }

  private GradientDrawable rect(int color, float r) {
    GradientDrawable d = new GradientDrawable();
    d.setColor(color);
    d.setCornerRadius(u(r));
    return d;
  }

  private GradientDrawable pill(int c1, int c2, float r) {
    GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[]{c1, c2});
    d.setCornerRadius(u(r));
    return d;
  }

  private GradientDrawable ring(float r, int color, float w) {
    GradientDrawable d = new GradientDrawable();
    d.setColor(0x00000000);
    d.setCornerRadius(u(r));
    d.setStroke(Math.max(2, u(w)), color);
    return d;
  }

  private GradientDrawable fade(GradientDrawable.Orientation o, int... colors) { return new GradientDrawable(o, colors); }

  private String resolveUrl(String url) {
    if (url == null || url.isEmpty()) return "";
    return url.startsWith("https://") ? url : "https://miraculoushub.co.uk/" + url.replaceFirst("^/", "");
  }

  private void artwork(ImageView view, String url) {
    String resolved = resolveUrl(url);
    if (resolved.startsWith("https://"))
      Glide.with(this).load(resolved).centerCrop().transition(DrawableTransitionOptions.withCrossFade(220)).into(view);
  }

  private int topIn(View v, View ancestor) {
    int y = 0;
    View cur = v;
    while (cur != null && cur != ancestor) {
      y += cur.getTop();
      if (!(cur.getParent() instanceof View)) break;
      cur = (View) cur.getParent();
    }
    return y;
  }

  private void scrollToSection(View section) {
    if (mainScroll == null || content == null || section == null) return;
    mainScroll.smoothScrollTo(0, Math.max(0, topIn(section, content) - u(36)));
  }

  private void scrollRow(HorizontalScrollView hs, View card) {
    if (hs != null) hs.smoothScrollTo(Math.max(0, card.getLeft() - u(MARGIN - 20)), 0);
  }

  private void focusScale(View v, boolean focused, float amount) {
    v.animate().scaleX(focused ? amount : 1f).scaleY(focused ? amount : 1f).setDuration(140).start();
  }

  private TextView button(String label, boolean primary, View section, Runnable action) {
    TextView b = text(label, 28, TXT, 2);
    b.setGravity(Gravity.CENTER);
    b.setPadding(u(44), u(22), u(44), u(22));
    b.setFocusable(true);
    b.setClickable(true);
    b.setBackground(primary ? pill(ACCENT, ACCENT2, 16) : rect(0x2effffff, 16));
    b.setOnFocusChangeListener((v, f) -> {
      b.setBackground(f ? rect(0xfff5f5fa, 16) : primary ? pill(ACCENT, ACCENT2, 16) : rect(0x2effffff, 16));
      b.setTextColor(f ? BG : TXT);
      focusScale(b, f, 1.07f);
      if (f) scrollToSection(section);
    });
    b.setOnClickListener(v -> action.run());
    return b;
  }

  // ───────────────────────── splash ─────────────────────────
  private void showSplash() {
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(BG);
    setContentView(root);
    ImageView art = new ImageView(this);
    art.setScaleType(ImageView.ScaleType.CENTER_CROP);
    root.addView(art, new FrameLayout.LayoutParams(-1, -1));
    Glide.with(this).load(POSTER).centerCrop().into(art);
    View shade = new View(this);
    shade.setBackground(fade(GradientDrawable.Orientation.TOP_BOTTOM, 0xaa06140e, 0xf206140e, 0xff06140e));
    root.addView(shade, new FrameLayout.LayoutParams(-1, -1));

    LinearLayout panel = vertical();
    panel.setGravity(Gravity.CENTER);
    root.addView(panel, new FrameLayout.LayoutParams(-1, -1));
    LinearLayout brand = horizontal();
    brand.setGravity(Gravity.CENTER_VERTICAL);
    TextView word = text("MIRACULOUS", 84, TXT, 3);
    word.setLetterSpacing(0.06f);
    brand.addView(word);
    TextView hub = text("HUB", 34, TXT, 3);
    hub.setPadding(u(18), u(8), u(18), u(8));
    hub.setBackground(pill(ACCENT, ACCENT2, 12));
    LinearLayout.LayoutParams hp = new LinearLayout.LayoutParams(-2, -2);
    hp.leftMargin = u(20);
    brand.addView(hub, hp);
    panel.addView(brand);
    space(panel, 46);
    ProgressBar spinner = new ProgressBar(this);
    spinner.setIndeterminateTintList(ColorStateList.valueOf(ACCENT2));
    panel.addView(spinner, new LinearLayout.LayoutParams(u(64), u(64)));
    space(panel, 22);
    TextView status = text("Connecting to MiraculousHub…", 28, MUTED, 1);
    status.setGravity(Gravity.CENTER);
    panel.addView(status);
    TextView retry = button("↻   Try again", true, null, this::showSplash);
    retry.setVisibility(View.GONE);
    LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-2, -2);
    rp.topMargin = u(34);
    panel.addView(retry, rp);

    new Thread(() -> {
      boolean online = false;
      String issue = "The MiraculousHub server is not responding.";
      try {
        HttpURLConnection conn = (HttpURLConnection) new URL(HOST).openConnection();
        conn.setConnectTimeout(7000);
        conn.setReadTimeout(7000);
        conn.setRequestMethod("GET");
        int code = conn.getResponseCode();
        online = code >= 200 && code < 400;
        conn.disconnect();
        if (!online) issue = "Server returned HTTP " + code + ".";
      } catch (Exception ex) { issue = "Check your internet connection and try again."; }
      final boolean connected = online;
      final String message = issue;
      runOnUiThread(() -> {
        if (isFinishing()) return;
        if (connected) { render(false); refresh(); checkAppUpdates(); }
        else {
          spinner.setVisibility(View.GONE);
          status.setText(message);
          status.setTextColor(TXT);
          retry.setVisibility(View.VISIBLE);
          retry.requestFocus();
        }
      });
    }).start();
  }

  // ───────────────────────── data ─────────────────────────
  private void loadBundled() {
    try (InputStream in = getAssets().open("episodes.json")) {
      ByteArrayOutputStream data = new ByteArrayOutputStream();
      byte[] buffer = new byte[8192];
      int n;
      while ((n = in.read(buffer)) != -1) data.write(buffer, 0, n);
      JSONArray all = new JSONArray(data.toString("UTF-8"));
      for (int i = 0; i < all.length(); i++) { JSONObject item = all.optJSONObject(i); if (item != null) bundled.add(item); }
      episodes.addAll(bundled);
    } catch (Exception e) { android.util.Log.e("MiraculousTV", "Missing bundled catalogue", e); }
  }

  private String getText(String endpoint, int maxBytes) throws Exception {
    HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
    conn.setConnectTimeout(8500);
    conn.setReadTimeout(8500);
    conn.setRequestProperty("Accept", "application/json, text/javascript");
    conn.setRequestProperty("Cache-Control", "no-cache");
    conn.setRequestProperty("User-Agent", "MiraculousHubTV/2.0");
    int status = conn.getResponseCode();
    if (status != 200) { conn.disconnect(); throw new IOException("HTTP " + status); }
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    try (InputStream in = conn.getInputStream()) {
      byte[] b = new byte[8192];
      int n;
      while ((n = in.read(b)) != -1) {
        if (out.size() + n > maxBytes) throw new IOException("Response too large");
        out.write(b, 0, n);
      }
    } finally { conn.disconnect(); }
    return out.toString("UTF-8");
  }

  private void refresh() {
    if (updating) return;
    updating = true;
    lastLibrarySync = System.currentTimeMillis();
    new Thread(() -> {
      LinkedHashMap<String, JSONObject> map = new LinkedHashMap<>();
      for (JSONObject row : bundled) map.put(row.optString("code"), row);
      String failure = "";
      ArrayList<JSONObject> ts = new ArrayList<>();
      ArrayList<JSONObject> tm = new ArrayList<>();
      try {
        // The site's own catalogue first: the APK's bundled fallback can get old.
        String script = getText("https://miraculoushub.co.uk/data.js", 1400000);
        int marker = script.indexOf("window.MH_EPISODES"), open = script.indexOf('[', marker);
        int close = script.indexOf("];", open);
        if (marker < 0 || open < 0 || close < 0) throw new IOException("Website episode data not found");
        JSONArray site = new JSONArray(script.substring(open, close + 1));
        LinkedHashMap<String, JSONObject> fromWebsite = new LinkedHashMap<>();
        for (int i = 0; i < site.length(); i++) {
          JSONObject row = site.optJSONObject(i);
          if (row == null) continue;
          int season = row.optInt("season"), ep = row.optInt("episode");
          if (season < 1 || season > 7 || ep < 1 || ep > 99) continue;
          String code = String.format(Locale.US, "S%02dE%02d", season, ep);
          if (row.optBoolean("available", true)) fromWebsite.put(code, row);
        }
        if (!fromWebsite.isEmpty()) map = fromWebsite;
      } catch (Exception ex) { failure = "Website library: " + ex.getMessage(); }
      try {
        // Same upload catalogue used by upload.html and catalog.js on the website.
        JSONArray rows = new JSONObject(getText(CATALOG, 2000000)).getJSONArray("entries");
        for (int i = 0; i < rows.length(); i++) {
          JSONObject row = rows.optJSONObject(i);
          if (row == null) continue;
          if ("trailer".equals(row.optString("kind"))) {
            if (row.optString("id").matches("[a-z0-9][a-z0-9-]{0,79}")) ts.add(row);
            continue;
          }
          if ("timer".equals(row.optString("kind"))) {
            if (row.optBoolean("enabled", true) && !row.optString("targetAt").isEmpty()) tm.add(row);
            continue;
          }
          if (!"episode".equals(row.optString("kind"))) continue;
          int season = row.optInt("season"), ep = row.optInt("episode");
          if (season < 1 || season > 7 || ep < 1 || ep > 99) continue;
          String code = String.format(Locale.US, "S%02dE%02d", season, ep);
          if (!row.optBoolean("available", true)) { map.remove(code); continue; }
          JSONObject copy = new JSONObject(row.toString());
          copy.put("code", code);
          copy.put("videoPath", "/video/" + code.toLowerCase(Locale.US));
          map.put(code, copy);
        }
      } catch (Exception ex) { failure += (failure.isEmpty() ? "" : " • ") + "Upload catalogue: " + ex.getMessage(); }
      ArrayList<JSONObject> updated = new ArrayList<>(map.values());
      updated.sort((x, y) -> {
        int c = Integer.compare(x.optInt("season"), y.optInt("season"));
        return c != 0 ? c : Integer.compare(x.optInt("episode"), y.optInt("episode"));
      });
      final String problem = failure;
      final String sig = updated.toString() + "|" + ts.toString() + "|" + tm.toString() + "|" + problem;
      handler.post(() -> {
        updating = false;
        if (sig.equals(lastSig)) return;      // nothing changed: don't rebuild the screen under the viewer
        lastSig = sig;
        catalogError = problem;
        episodes.clear();
        episodes.addAll(updated);
        trailers.clear();
        trailers.addAll(ts);
        timers.clear();
        timers.addAll(tm);
        if (content != null) render(false);
      });
    }).start();
  }

  private ArrayList<JSONObject> latest(int count) {
    ArrayList<JSONObject> all = new ArrayList<>(episodes);
    Collections.reverse(all);
    return all.size() > count ? new ArrayList<>(all.subList(0, count)) : all;
  }

  private ArrayList<JSONObject> bySeason(int season) {
    ArrayList<JSONObject> all = new ArrayList<>();
    for (JSONObject x : episodes) if (x.optInt("season") == season) all.add(x);
    return all;
  }

  private String[][] shows() {
    return new String[][]{{"Death Note", "death-note", "37"}, {"Attack on Titan", "attack-on-titan", "94"}, {"Black Clover", "black-clover", "170"}};
  }

  private String cover(String slug) {
    if ("death-note".equals(slug)) return "https://cdn.myanimelist.net/images/anime/1079/138100.jpg";
    if ("attack-on-titan".equals(slug)) return "https://cdn.myanimelist.net/images/anime/10/47347.jpg";
    return "https://cdn.myanimelist.net/images/anime/2/88336.jpg";
  }

  private String showName(String slug) {
    for (String[] s : shows()) if (s[1].equals(slug)) return s[0];
    return slug;
  }

  private int showCount(String slug) {
    for (String[] s : shows()) if (s[1].equals(slug)) return Integer.parseInt(s[2]);
    return 0;
  }

  // ───────────────────────── page shell ─────────────────────────
  private void render(boolean focusNav) {
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(BG);
    setContentView(root);
    navTabs.clear();
    timerClocks.clear();
    primaryFocus = null;

    // ambient glow sits behind the sidebar, so it never washes over the nav
    View glow = new View(this);
    glow.setBackground(fade(GradientDrawable.Orientation.TOP_BOTTOM, 0x40d7263d, 0x00d7263d));
    root.addView(glow, new FrameLayout.LayoutParams(-1, u(260), Gravity.TOP));

    LinearLayout shell = horizontal();
    shell.setClipChildren(true);
    root.addView(shell, new FrameLayout.LayoutParams(-1, -1));

    buildNav(shell);

    mainScroll = new ScrollView(this);
    mainScroll.setVerticalScrollBarEnabled(false);
    mainScroll.setClipChildren(true);
    mainScroll.setClipToPadding(true);
    shell.addView(mainScroll, new LinearLayout.LayoutParams(0, -1, 1));
    content = vertical();
    content.setPadding(0, 0, 0, u(120));
    mainScroll.addView(content, new FrameLayout.LayoutParams(-1, -2));

    if ("Home".equals(page)) home();
    else if ("Episodes".equals(page)) seriesPage();
    else if ("Upcoming".equals(page)) newPage();
    else if ("Anime".equals(page)) animePage();
    else if ("Trailers".equals(page)) trailersPage();
    else if ("Continue".equals(page)) continuePage();
    else if ("Live".equals(page)) livePage();
    else home();

    content.setAlpha(0f);
    content.animate().alpha(1f).setDuration(260).start();
    immersive();
    handler.removeCallbacks(clockTick);
    handler.post(clockTick);

    final View target = focusNav || primaryFocus == null ? navTabs.get(page) : primaryFocus;
    if (target != null) root.post(target::requestFocus);
  }

  /** Left-hand sidebar navigation: brand, vertical page list, account at the foot. */
  private void buildNav(LinearLayout shell) {
    LinearLayout side = vertical();
    side.setPadding(u(44), u(52), u(28), u(44));
    side.setBackground(fade(GradientDrawable.Orientation.TOP_BOTTOM, 0xf20b1a12, 0xf806140e));
    shell.addView(side, new LinearLayout.LayoutParams(u(400), -1));

    TextView word = text("MIRACULOUS", 32, TXT, 3);
    word.setLetterSpacing(0.06f);
    side.addView(word);
    TextView hub = text("HUB", 18, TXT, 3);
    hub.setPadding(u(11), u(5), u(11), u(5));
    hub.setBackground(pill(GOLD, ACCENT, 8));
    LinearLayout.LayoutParams hp = new LinearLayout.LayoutParams(-2, -2);
    hp.topMargin = u(10);
    side.addView(hub, hp);
    space(side, 44);

    String[][] tabs = {{"Home", "Home"}, {"Series", "Episodes"}, {"Anime", "Anime"}, {"New", "Upcoming"}, {"Trailers", "Trailers"}, {"Live", "Live"}, {"My List", "Continue"}};
    for (String[] entry : tabs) {
      final String target = entry[1];
      final boolean selected = target.equals(page);
      TextView tab = text(entry[0], 28, selected ? TXT : MUTED, selected ? 2 : 1);
      tab.setGravity(Gravity.CENTER_VERTICAL);
      tab.setPadding(u(28), u(16), u(28), u(16));
      tab.setFocusable(true);
      tab.setClickable(true);
      tab.setBackground(selected ? rect(0x24ffd27a, 30) : rect(0x00000000, 30));
      LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(-1, -2);
      tp.bottomMargin = u(8);
      side.addView(tab, tp);
      navTabs.put(target, tab);
      tab.setOnFocusChangeListener((v, f) -> {
        tab.setBackground(f ? pill(ACCENT, ACCENT2, 30) : selected ? rect(0x24ffd27a, 30) : rect(0x00000000, 30));
        tab.setTextColor(f || selected ? TXT : MUTED);
        focusScale(tab, f, 1.04f);
        if (f && mainScroll != null) mainScroll.smoothScrollTo(0, 0);
      });
      tab.setOnClickListener(v -> {
        if (target.equals(page) && selectedAnime.isEmpty()) return;
        page = target;
        selectedAnime = "";
        render(true);
      });
    }
    side.addView(new View(this), new LinearLayout.LayoutParams(1, 0, 1));

    FirebaseUser user = TvFirebase.auth(this).getCurrentUser();
    LinearLayout account = horizontal();
    account.setGravity(Gravity.CENTER_VERTICAL);
    account.setPadding(u(12), u(12), u(20), u(12));
    account.setFocusable(true);
    account.setClickable(true);
    account.setBackground(rect(0x1affffff, 30));
    String initial = "?";
    if (user != null) {
      String who = user.getEmail() != null ? user.getEmail() : user.getDisplayName();
      if (who != null && !who.isEmpty()) initial = who.substring(0, 1).toUpperCase(Locale.US);
    }
    TextView avatar = text(user == null ? "+" : initial, 26, TXT, 3);
    avatar.setGravity(Gravity.CENTER);
    avatar.setBackground(pill(PURPLE, ACCENT, 40));
    account.addView(avatar, new LinearLayout.LayoutParams(u(48), u(48)));
    TextView accountLabel = text(user == null ? "Sign in" : "Account", 24, TXT, 2);
    LinearLayout.LayoutParams al = new LinearLayout.LayoutParams(-2, -2);
    al.leftMargin = u(14);
    account.addView(accountLabel, al);
    side.addView(account, new LinearLayout.LayoutParams(-1, -2));
    account.setOnFocusChangeListener((v, f) -> {
      account.setBackground(f ? pill(ACCENT, ACCENT2, 30) : rect(0x1affffff, 30));
      focusScale(account, f, 1.04f);
    });
    account.setOnClickListener(v -> startActivity(new Intent(this, AccountActivity.class)));
  }

  // ───────────────────────── sections ─────────────────────────
  private LinearLayout section(LinearLayout parent, String heading, String subtitle) {
    LinearLayout s = vertical();
    parent.addView(s, new LinearLayout.LayoutParams(-1, -2));
    TextView h = text(heading, 40, TXT, 2);
    h.setPadding(u(MARGIN), 0, u(MARGIN), 0);
    s.addView(h);
    if (subtitle != null) {
      TextView sub = text(subtitle, 24, MUTED, 0);
      sub.setPadding(u(MARGIN), u(8), u(MARGIN), 0);
      s.addView(sub);
    }
    space(s, 20);
    return s;
  }

  private void pageHeader(String heading, String subtitle) {
    TextView h = text(heading, 64, TXT, 3);
    h.setPadding(u(MARGIN), u(18), u(MARGIN), 0);
    content.addView(h);
    if (subtitle != null) {
      TextView sub = text(subtitle, 26, MUTED, 0);
      sub.setPadding(u(MARGIN), u(10), u(MARGIN), 0);
      content.addView(sub);
    }
    space(content, 36);
  }

  private void emptyNote(LinearLayout parent, String message) {
    TextView t = text(message, 26, DIM, 1);
    t.setPadding(u(MARGIN), u(10), u(MARGIN), u(40));
    parent.addView(t);
  }

  /** Horizontal rail of 16:9 cards. */
  private void rail(LinearLayout parent, String heading, ArrayList<JSONObject> items, int cardWidth) {
    LinearLayout s = section(parent, heading, null);
    if (items.isEmpty()) {
      emptyNote(s, catalogError.isEmpty() ? "Nothing here yet." : "The live catalogue could not be reached. It will retry automatically.");
      space(parent, 30);
      return;
    }
    HorizontalScrollView hs = new HorizontalScrollView(this);
    hs.setHorizontalScrollBarEnabled(false);
    hs.setClipChildren(false);
    hs.setClipToPadding(false);
    s.addView(hs);
    LinearLayout strip = horizontal();
    strip.setPadding(u(MARGIN), u(16), u(MARGIN), u(26));
    hs.addView(strip);
    int max = Math.min(items.size(), 60);
    for (int i = 0; i < max; i++) strip.addView(card(items.get(i), cardWidth, s, hs));
    space(parent, 24);
  }

  /** Grid of 16:9 cards, COLS across, rows added straight to parent. */
  private void grid(LinearLayout parent, ArrayList<JSONObject> items) {
    int cw = (1920 - 2 * MARGIN - (COLS - 1) * GAP) / COLS;
    for (int i = 0; i < items.size(); i += COLS) {
      LinearLayout row = horizontal();
      row.setPadding(u(MARGIN), u(12), u(MARGIN), u(22));
      parent.addView(row, new LinearLayout.LayoutParams(-1, -2));
      for (int j = i; j < Math.min(items.size(), i + COLS); j++) row.addView(card(items.get(j), cw, row, null));
    }
  }

  private View card(JSONObject item, int w, View section, HorizontalScrollView hs) {
    final String title = item.optString("title", "Episode"), code = item.optString("code", "");
    final boolean trailer = "trailer".equals(item.optString("kind"));
    final int season = item.optInt("season"), ep = item.optInt("episode");
    int h = w * 9 / 16;

    LinearLayout card = vertical();
    card.setFocusable(true);
    card.setClickable(true);
    LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(u(w), -2);
    cp.rightMargin = u(GAP);
    card.setLayoutParams(cp);

    FrameLayout art = new FrameLayout(this);
    GradientDrawable artBg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{0xff2e1f45, 0xff14141f});
    artBg.setCornerRadius(u(18));
    art.setBackground(artBg);
    art.setClipToOutline(true);
    card.addView(art, new LinearLayout.LayoutParams(u(w), u(h)));

    ImageView img = new ImageView(this);
    img.setScaleType(ImageView.ScaleType.CENTER_CROP);
    art.addView(img, new FrameLayout.LayoutParams(-1, -1));
    String thumb = item.optString("thumbnail", "");
    if (thumb.isEmpty() && season == 7) thumb = POSTER;
    if (thumb.isEmpty() && item.optString("videoPath", "").contains("/anime/")) {
      String[] seg = item.optString("videoPath").split("/");
      if (seg.length > 3) thumb = cover(seg[3]);
    }
    artwork(img, thumb);

    View shade = new View(this);
    shade.setBackground(fade(GradientDrawable.Orientation.BOTTOM_TOP, 0xcc06140e, 0x0006140e));
    art.addView(shade, new FrameLayout.LayoutParams(-1, u(h * 0.55f), Gravity.BOTTOM));

    String badgeText = trailer ? "TRAILER" : season > 0 ? "S" + season + " · E" + ep : code;
    if (!badgeText.isEmpty()) {
      TextView badge = text(badgeText, 19, TXT, 2);
      badge.setPadding(u(12), u(6), u(12), u(6));
      badge.setBackground(rect(trailer ? 0xe6d7263d : 0xcc06140e, 8));
      FrameLayout.LayoutParams bp = new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.START);
      bp.setMargins(u(14), u(14), 0, 0);
      art.addView(badge, bp);
    }

    TextView play = text("▶", 30, TXT, 2);
    play.setGravity(Gravity.CENTER);
    play.setBackground(pill(ACCENT, ACCENT2, 60));
    play.setPadding(u(4), 0, 0, 0);
    play.setAlpha(0f);
    art.addView(play, new FrameLayout.LayoutParams(u(76), u(76), Gravity.CENTER));

    double progress = item.optDouble("_progress", 0);
    if (progress > 0.01) {
      LinearLayout bar = new LinearLayout(this);
      bar.setWeightSum(1000f);
      bar.setBackgroundColor(0x99000000);
      View fill = new View(this);
      fill.setBackgroundColor(ACCENT2);
      bar.addView(fill, new LinearLayout.LayoutParams(0, -1, (float) Math.max(30, Math.min(1000, progress * 1000))));
      art.addView(bar, new FrameLayout.LayoutParams(-1, u(7), Gravity.BOTTOM));
    }

    View focusRing = new View(this);
    focusRing.setBackground(ring(18, 0xffffffff, 4));
    focusRing.setAlpha(0f);
    art.addView(focusRing, new FrameLayout.LayoutParams(-1, -1));

    LinearLayout info = vertical();
    info.setPadding(u(4), u(14), u(4), 0);
    card.addView(info, new LinearLayout.LayoutParams(u(w), -2));
    TextView name = text(title, 26, MUTED, 2);
    name.setMaxLines(1);
    name.setEllipsize(TextUtils.TruncateAt.END);
    info.addView(name);
    String metaText = trailer ? "Trailer & preview" : season > 0 ? "Season " + season + "  ·  Episode " + ep : code;
    TextView meta = text(metaText, 20, DIM, 1);
    meta.setPadding(0, u(5), 0, 0);
    info.addView(meta);

    card.setOnFocusChangeListener((v, f) -> {
      focusRing.animate().alpha(f ? 1f : 0f).setDuration(120).start();
      play.animate().alpha(f ? 1f : 0f).setDuration(140).start();
      name.setTextColor(f ? TXT : MUTED);
      focusScale(card, f, 1.07f);
      if (f) { scrollRow(hs, card); scrollToSection(section); }
    });
    card.setOnClickListener(v -> playItem(item));
    if (primaryFocus == null) primaryFocus = card;
    return card;
  }

  private void playItem(JSONObject item) {
    boolean trailer = "trailer".equals(item.optString("kind"));
    String title = item.optString("title", "Episode");
    String url = trailer ? HOST + "/video/trailer/" + item.optString("id") : HOST + item.optString("videoPath");
    if (!trailer)
      getPreferences(0).edit().putString("recentUrl", url).putString("recentTitle", title)
        .putString("recentKey", cloudKeyForItem(item)).putInt("recentSeason", item.optInt("season"))
        .putInt("recentEpisode", item.optInt("episode")).apply();
    launch(url, title, item);
  }

  // ───────────────────────── Home ─────────────────────────
  /** Live countdowns (the Christmas Update and anything else set in Upload Centre). */
  private String countdown(String iso) {
    try {
      java.text.SimpleDateFormat f = new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
      f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
      long remaining = f.parse(iso).getTime() - System.currentTimeMillis();
      if (remaining <= 0) return "Out now";
      long s = remaining / 1000;
      return (s / 86400) + "d " + String.format(Locale.US, "%02dh %02dm %02ds", (s % 86400) / 3600, (s % 3600) / 60, s % 60);
    } catch (Exception e) {
      return "Date unavailable";
    }
  }

  private void countdownRail() {
    if (timers.isEmpty()) return;
    LinearLayout s = section(content, "Countdowns", null);
    HorizontalScrollView hs = new HorizontalScrollView(this);
    hs.setHorizontalScrollBarEnabled(false);
    hs.setClipChildren(false);
    hs.setClipToPadding(false);
    s.addView(hs);
    LinearLayout strip = horizontal();
    strip.setPadding(u(MARGIN), u(8), u(MARGIN), u(26));
    hs.addView(strip);
    for (JSONObject t : timers) {
      LinearLayout c = vertical();
      c.setPadding(u(36), u(30), u(36), u(30));
      c.setBackground(rect(BERRY, 24));
      LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(u(700), -2);
      cp.rightMargin = u(GAP);
      strip.addView(c, cp);
      c.addView(text("\u2744 " + t.optString("title"), 34, GOLD, 2));
      TextView desc = text(t.optString("description"), 22, MUTED, 0);
      desc.setPadding(0, u(8), 0, 0);
      c.addView(desc);
      boolean delayed = "delayed".equals(t.optString("status"));
      TextView clock = text(delayed ? "Delayed" : countdown(t.optString("targetAt")), 52, GOLD, 3);
      clock.setPadding(0, u(18), 0, 0);
      clock.setTag(t.optString("targetAt"));
      c.addView(clock);
      if (!delayed) timerClocks.add(clock);
    }
    space(content, 24);
  }

  private void home() {
    hero();
    liveBanner();
    countdownRail();
    LinearLayout history = vertical();
    content.addView(history, new LinearLayout.LayoutParams(-1, -2));
    continueRail(history);
    rail(content, "New  ·  Season 7", bySeason(7), 400);
    rail(content, "Recently added", latest(18), 400);
    animeRail();
    if (!trailers.isEmpty()) rail(content, "Trailers & previews", new ArrayList<>(trailers), 400);
  }

  private void hero() {
    FrameLayout hero = new FrameLayout(this);
    hero.setClipChildren(false);
    content.addView(hero, new LinearLayout.LayoutParams(-1, u(620)));

    ImageView backdrop = new ImageView(this);
    backdrop.setScaleType(ImageView.ScaleType.CENTER_CROP);
    hero.addView(backdrop, new FrameLayout.LayoutParams(-1, -1));
    artwork(backdrop, POSTER);
    View side = new View(this);
    side.setBackground(fade(GradientDrawable.Orientation.LEFT_RIGHT, 0xff06140e, 0xf006140e, 0x8806140e, 0x0006140e));
    hero.addView(side, new FrameLayout.LayoutParams(-1, -1));
    View floor = new View(this);
    floor.setBackground(fade(GradientDrawable.Orientation.BOTTOM_TOP, 0xff06140e, 0xcc06140e, 0x0006140e));
    hero.addView(floor, new FrameLayout.LayoutParams(-1, -1));

    LinearLayout details = vertical();
    details.setPadding(u(MARGIN), 0, 0, u(46));
    hero.addView(details, new FrameLayout.LayoutParams(u(1100), -2, Gravity.BOTTOM | Gravity.START));

    final JSONObject le = latest(1).isEmpty() ? null : latest(1).get(0);
    TextView chip = text(le != null ? "NEW EPISODE  ·  SEASON " + le.optInt("season") : "MIRACULOUSHUB", 20, TXT, 2);
    chip.setLetterSpacing(0.12f);
    chip.setPadding(u(16), u(8), u(16), u(8));
    chip.setBackground(pill(ACCENT, ACCENT2, 10));
    details.addView(chip, new LinearLayout.LayoutParams(-2, -2));
    space(details, 22);
    TextView name = text("MIRACULOUS", 112, TXT, 3);
    name.setLetterSpacing(0.02f);
    details.addView(name);
    space(details, 6);
    TextView sub = text(le != null ? le.optString("title", "Latest episode") : "Tales of Ladybug & Cat Noir", 38, 0xffe6e6f2, 1);
    sub.setMaxLines(1);
    sub.setEllipsize(TextUtils.TruncateAt.END);
    details.addView(sub);
    space(details, 14);
    TextView desc = text("The city needs its heroes. Jump into the newest episode, pick up where you left off, or explore every season.", 26, MUTED, 0);
    desc.setMaxLines(2);
    desc.setLineSpacing(u(4), 1f);
    details.addView(desc, new LinearLayout.LayoutParams(u(900), -2));
    space(details, 30);

    LinearLayout buttons = horizontal();
    details.addView(buttons);
    String playLabel = le != null ? "▶   Play  S" + le.optInt("season") + " · E" + le.optInt("episode") : "▶   Browse episodes";
    TextView play = button(playLabel, true, hero, () -> { if (le != null) playItem(le); else { page = "Episodes"; render(true); } });
    buttons.addView(play);
    primaryFocus = play;
    final String recent = getPreferences(0).getString("recentTitle", "");
    if (!recent.isEmpty()) {
      TextView resume = button("↺   Resume", false, hero, () -> {
        String url = getPreferences(0).getString("recentUrl", "");
        if (url.startsWith("https://")) {
          Intent intent = new Intent(this, PlayerActivity.class);
          intent.putExtra("url", url);
          intent.putExtra("title", recent);
          intent.putExtra("cloudKey", getPreferences(0).getString("recentKey", ""));
          intent.putExtra("season", getPreferences(0).getInt("recentSeason", 0));
          intent.putExtra("episode", getPreferences(0).getInt("recentEpisode", 0));
          startActivity(intent);
        }
      });
      LinearLayout.LayoutParams rp = new LinearLayout.LayoutParams(-2, -2);
      rp.leftMargin = u(18);
      buttons.addView(resume, rp);
    }
    TextView browse = button("All episodes", false, hero, () -> { page = "Episodes"; render(true); });
    LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-2, -2);
    bp.leftMargin = u(18);
    buttons.addView(browse, bp);
  }

  private void liveBanner() {
    LinearLayout bar = horizontal();
    bar.setGravity(Gravity.CENTER_VERTICAL);
    bar.setPadding(u(34), u(22), u(34), u(22));
    bar.setFocusable(true);
    bar.setClickable(true);
    bar.setBackground(rect(SURFACE, 20));
    LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1, -2);
    bp.setMargins(u(MARGIN), u(10), u(MARGIN), u(34));
    content.addView(bar, bp);

    TextView dot = text("●", 26, ACCENT2, 2);
    bar.addView(dot);
    LinearLayout copy = vertical();
    LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(0, -2, 1);
    cp.leftMargin = u(20);
    bar.addView(copy, cp);
    copy.addView(text("MiraculousHub Live", 30, TXT, 2));
    TextView sub = text("Watch the live stream and see countdowns to the next release.", 22, MUTED, 0);
    sub.setPadding(0, u(6), 0, 0);
    copy.addView(sub);
    TextView go = text("Open  →", 26, ACCENT2, 2);
    bar.addView(go);
    bar.setOnFocusChangeListener((v, f) -> {
      bar.setBackground(f ? rect(SURFACE2, 20) : rect(SURFACE, 20));
      go.setTextColor(f ? TXT : ACCENT2);
      focusScale(bar, f, 1.02f);
      if (f) scrollToSection(bar);
    });
    bar.setOnClickListener(v -> startActivity(new Intent(this, LiveActivity.class)));
  }

  private void continueRail(LinearLayout holder) {
    FirebaseUser user = TvFirebase.auth(this).getCurrentUser();
    if (user == null) return;
    loadHistory(15, (items, ok) -> {
      if (!"Home".equals(page) || holder.getParent() == null || !ok) return;
      ArrayList<JSONObject> unfinished = new ArrayList<>();
      for (JSONObject it : items) if (it.optDouble("_progress", 0) < 0.96) unfinished.add(it);
      if (unfinished.isEmpty()) return;
      rail(holder, "Continue watching", unfinished, 400);
    });
  }

  private void animeRail() {
    LinearLayout s = section(content, "Monthly anime", null);
    HorizontalScrollView hs = new HorizontalScrollView(this);
    hs.setHorizontalScrollBarEnabled(false);
    hs.setClipChildren(false);
    hs.setClipToPadding(false);
    s.addView(hs);
    LinearLayout strip = horizontal();
    strip.setPadding(u(MARGIN), u(16), u(MARGIN), u(26));
    hs.addView(strip);
    for (String[] show : shows()) strip.addView(animeCard(show, s, hs));
    space(content, 24);
  }

  private View animeCard(String[] show, View section, HorizontalScrollView hs) {
    FrameLayout card = new FrameLayout(this);
    card.setFocusable(true);
    card.setClickable(true);
    GradientDrawable bg = rect(SURFACE, 20);
    card.setBackground(bg);
    card.setClipToOutline(true);
    LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(u(520), u(292));
    p.rightMargin = u(GAP);
    card.setLayoutParams(p);
    ImageView image = new ImageView(this);
    image.setScaleType(ImageView.ScaleType.CENTER_CROP);
    card.addView(image, new FrameLayout.LayoutParams(-1, -1));
    artwork(image, cover(show[1]));
    View shade = new View(this);
    shade.setBackground(fade(GradientDrawable.Orientation.TOP_BOTTOM, 0x1006140e, 0xf506140e));
    card.addView(shade, new FrameLayout.LayoutParams(-1, -1));
    LinearLayout info = vertical();
    info.setPadding(u(26), 0, u(26), u(24));
    card.addView(info, new FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM));
    TextView tag = text("MONTHLY COLLECTION", 18, ACCENT2, 2);
    tag.setLetterSpacing(0.1f);
    info.addView(tag);
    TextView title = text(show[0], 38, TXT, 3);
    title.setPadding(0, u(6), 0, 0);
    info.addView(title);
    TextView count = text(show[2] + " episodes", 22, MUTED, 1);
    count.setPadding(0, u(6), 0, 0);
    info.addView(count);
    View focusRing = new View(this);
    focusRing.setBackground(ring(20, 0xffffffff, 4));
    focusRing.setAlpha(0f);
    card.addView(focusRing, new FrameLayout.LayoutParams(-1, -1));
    card.setOnFocusChangeListener((v, f) -> {
      focusRing.animate().alpha(f ? 1f : 0f).setDuration(120).start();
      focusScale(card, f, 1.05f);
      if (f) { scrollRow(hs, card); scrollToSection(section); }
    });
    card.setOnClickListener(v -> { page = "Anime"; selectedAnime = show[1]; selectedBatch = 1; render(false); });
    return card;
  }

  // ───────────────────────── Series / New / Trailers ─────────────────────────
  private void seriesPage() {
    pageHeader("Miraculous", "Every season, ready to watch. Pick a season, then press OK on an episode.");
    seasonChips();
    ArrayList<JSONObject> list = bySeason(selectedSeason);
    if (list.isEmpty()) emptyNote(content, "No episodes uploaded for this season yet.");
    else grid(content, list);
  }

  private void seasonChips() {
    HorizontalScrollView hs = new HorizontalScrollView(this);
    hs.setHorizontalScrollBarEnabled(false);
    hs.setClipChildren(false);
    hs.setClipToPadding(false);
    content.addView(hs);
    LinearLayout strip = horizontal();
    strip.setPadding(u(MARGIN - 6), u(8), u(MARGIN), u(26));
    hs.addView(strip);
    for (int s = 7; s >= 1; s--) {
      final int chosen = s;
      final boolean on = chosen == selectedSeason;
      TextView chip = text("Season " + s, 28, on ? TXT : MUTED, 2);
      chip.setGravity(Gravity.CENTER);
      chip.setPadding(u(34), u(18), u(34), u(18));
      chip.setFocusable(true);
      chip.setClickable(true);
      chip.setBackground(on ? pill(ACCENT, ACCENT2, 40) : rect(SURFACE2, 40));
      LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-2, -2);
      cp.rightMargin = u(14);
      strip.addView(chip, cp);
      chip.setOnFocusChangeListener((v, f) -> {
        chip.setBackground(f ? rect(0xfff5f5fa, 40) : on ? pill(ACCENT, ACCENT2, 40) : rect(SURFACE2, 40));
        chip.setTextColor(f ? BG : on ? TXT : MUTED);
        focusScale(chip, f, 1.06f);
        if (f) { scrollRow(hs, chip); if (mainScroll != null) mainScroll.smoothScrollTo(0, 0); }
      });
      chip.setOnClickListener(v -> { selectedSeason = chosen; render(false); });
      if (on) primaryFocus = chip;
    }
  }

  private void newPage() {
    pageHeader("New & upcoming", "Season 7 and the newest releases.");
    rail(content, "Season 7", bySeason(7), 400);
    rail(content, "Recently added", latest(16), 400);
  }

  private void trailersPage() {
    pageHeader("Trailers & previews", "First looks and uploaded trailers.");
    if (trailers.isEmpty()) emptyNote(content, "No trailers uploaded yet.");
    else grid(content, new ArrayList<>(trailers));
  }

  // ───────────────────────── Anime ─────────────────────────
  private void animePage() {
    if (selectedAnime.isEmpty()) {
      pageHeader("Monthly anime", "Explore Death Note, Attack on Titan and Black Clover.");
      LinearLayout holder = vertical();
      content.addView(holder);
      HorizontalScrollView hs = new HorizontalScrollView(this);
      hs.setHorizontalScrollBarEnabled(false);
      hs.setClipChildren(false);
      hs.setClipToPadding(false);
      holder.addView(hs);
      LinearLayout strip = horizontal();
      strip.setPadding(u(MARGIN), u(16), u(MARGIN), u(26));
      hs.addView(strip);
      for (String[] show : shows()) {
        View c = animeCard(show, holder, hs);
        strip.addView(c);
        if (primaryFocus == null) primaryFocus = c;
      }
      return;
    }
    final String name = showName(selectedAnime);
    final int count = showCount(selectedAnime);
    TextView back = button("‹   All anime", false, content, () -> { selectedAnime = ""; render(false); });
    LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-2, -2);
    bp.setMargins(u(MARGIN), u(10), 0, u(26));
    content.addView(back, bp);
    pageHeader(name, count + " episodes  ·  select an episode to start playback");

    HorizontalScrollView hs = new HorizontalScrollView(this);
    hs.setHorizontalScrollBarEnabled(false);
    hs.setClipChildren(false);
    hs.setClipToPadding(false);
    content.addView(hs);
    LinearLayout strip = horizontal();
    strip.setPadding(u(MARGIN - 6), u(8), u(MARGIN), u(26));
    hs.addView(strip);
    for (int start = 1; start <= count; start += 24) {
      final int first = start;
      final boolean on = first == selectedBatch;
      TextView chip = text(first + " – " + Math.min(count, first + 23), 26, on ? TXT : MUTED, 2);
      chip.setGravity(Gravity.CENTER);
      chip.setPadding(u(30), u(16), u(30), u(16));
      chip.setFocusable(true);
      chip.setClickable(true);
      chip.setBackground(on ? pill(ACCENT, ACCENT2, 40) : rect(SURFACE2, 40));
      LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-2, -2);
      cp.rightMargin = u(14);
      strip.addView(chip, cp);
      chip.setOnFocusChangeListener((v, f) -> {
        chip.setBackground(f ? rect(0xfff5f5fa, 40) : on ? pill(ACCENT, ACCENT2, 40) : rect(SURFACE2, 40));
        chip.setTextColor(f ? BG : on ? TXT : MUTED);
        focusScale(chip, f, 1.06f);
        if (f) { scrollRow(hs, chip); scrollToSection(hs); }
      });
      chip.setOnClickListener(v -> { selectedBatch = first; render(false); });
      if (on) primaryFocus = chip;
    }

    ArrayList<JSONObject> batch = new ArrayList<>();
    for (int n = selectedBatch; n <= Math.min(count, selectedBatch + 23); n++) {
      try {
        JSONObject e = new JSONObject();
        e.put("title", name + " · Episode " + n);
        e.put("code", "EP " + n);
        e.put("thumbnail", cover(selectedAnime));
        String no = String.format(Locale.US, selectedAnime.equals("black-clover") ? "%03d" : "%02d", n);
        e.put("videoPath", "/video/anime/" + selectedAnime + "/e" + no);
        batch.add(e);
      } catch (JSONException ignored) { }
    }
    grid(content, batch);
  }

  // ───────────────────────── Live ─────────────────────────
  private void livePage() {
    pageHeader("MiraculousHub Live", "The live stream and release countdowns.");
    LinearLayout row = horizontal();
    row.setPadding(u(MARGIN), 0, u(MARGIN), 0);
    content.addView(row);
    TextView open = button("▶   Open live stream", true, content, () -> startActivity(new Intent(this, LiveActivity.class)));
    row.addView(open);
    primaryFocus = open;
    TextView countdowns = button("Release countdowns", false, content, () -> {
      Intent i = new Intent(this, LiveActivity.class);
      i.putExtra("pageUrl", "https://miraculoushub.co.uk/#upcoming-releases");
      startActivity(i);
    });
    LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-2, -2);
    cp.leftMargin = u(18);
    row.addView(countdowns, cp);
    TextView note = text("The live page is hosted on MiraculousHub, so the stream and countdowns update without a new app release.", 24, DIM, 0);
    note.setPadding(u(MARGIN), u(30), u(MARGIN), 0);
    content.addView(note);
  }

  // ───────────────────────── My List / history ─────────────────────────
  private void loadHistory(int limit, HistoryDone done) {
    FirebaseUser user = TvFirebase.auth(this).getCurrentUser();
    if (user == null) { done.run(new ArrayList<>(), false); return; }
    TvFirebase.database(this).collection("users").document(user.getUid()).collection("playback")
      .orderBy("updatedAt", Query.Direction.DESCENDING).limit(limit).get(Source.SERVER)
      .addOnCompleteListener(this, result -> {
        if (!result.isSuccessful()) { done.run(new ArrayList<>(), false); return; }
        ArrayList<JSONObject> out = new ArrayList<>();
        for (DocumentSnapshot snap : result.getResult().getDocuments()) {
          JSONObject base = findCloudEpisode(snap);
          if (base == null) continue;
          try {
            JSONObject copy = new JSONObject(base.toString());
            Double pos = snap.getDouble("position"), dur = snap.getDouble("duration");
            if (pos != null && dur != null && dur > 0) copy.put("_progress", Math.min(1.0, pos / dur));
            out.add(copy);
          } catch (JSONException ignored) { }
        }
        done.run(out, true);
      });
  }

  private void continuePage() {
    pageHeader("My list", "Watch on one device, resume on your TV, phone or the website.");
    FirebaseUser user = TvFirebase.auth(this).getCurrentUser();
    final LinearLayout holder = vertical();
    content.addView(holder, new LinearLayout.LayoutParams(-1, -2));
    if (user != null) {
      TextView loading = text("Loading your watch history…", 26, MUTED, 1);
      loading.setPadding(u(MARGIN), 0, u(MARGIN), u(30));
      holder.addView(loading);
      loadHistory(24, (items, ok) -> {
        if (!"Continue".equals(page) || holder.getParent() == null) return;
        holder.removeAllViews();
        if (!ok) { emptyNote(holder, "Couldn't reach your account. Check your connection and try again."); return; }
        if (items.isEmpty()) { emptyNote(holder, "No watch history yet. Start an episode on any device and it will appear here."); return; }
        grid(holder, items);
        if (primaryFocus != null) primaryFocus.requestFocus();
      });
    } else {
      LinearLayout box = vertical();
      box.setPadding(u(MARGIN), 0, u(MARGIN), u(30));
      holder.addView(box);
      box.addView(text("Sign in to sync your watch history across devices.", 28, MUTED, 1));
      space(box, 26);
      TextView signIn = button("Sign in with QR code", true, content, () -> startActivity(new Intent(this, AccountActivity.class)));
      box.addView(signIn, new LinearLayout.LayoutParams(-2, -2));
      primaryFocus = signIn;
    }
    final String url = getPreferences(0).getString("recentUrl", ""), label = getPreferences(0).getString("recentTitle", "");
    if (!url.isEmpty()) {
      LinearLayout s = section(content, "On this device", null);
      LinearLayout wrap = horizontal();
      wrap.setPadding(u(MARGIN), 0, u(MARGIN), 0);
      s.addView(wrap);
      TextView resume = button("▶   Resume  ·  " + label, false, s, () -> {
        Intent intent = new Intent(this, PlayerActivity.class);
        intent.putExtra("url", url);
        intent.putExtra("title", label);
        intent.putExtra("cloudKey", getPreferences(0).getString("recentKey", ""));
        intent.putExtra("season", getPreferences(0).getInt("recentSeason", 0));
        intent.putExtra("episode", getPreferences(0).getInt("recentEpisode", 0));
        startActivity(intent);
      });
      wrap.addView(resume);
      if (primaryFocus == null) primaryFocus = resume;
    }
  }

  private JSONObject findCloudEpisode(DocumentSnapshot doc) {
    String key = doc.getId(), title = doc.getString("title");
    try {
      if (key.matches("s[0-9]+e[0-9]+")) {
        int delimiter = key.indexOf('e'), season = Integer.parseInt(key.substring(1, delimiter)), episode = Integer.parseInt(key.substring(delimiter + 1));
        for (JSONObject e : episodes) if (e.optInt("season") == season && e.optInt("episode") == episode) return e;
        JSONObject item = new JSONObject();
        String code = String.format(Locale.US, "S%02dE%02d", season, episode);
        item.put("season", season);
        item.put("episode", episode);
        item.put("code", code);
        item.put("title", title == null ? "Episode " + episode : title);
        item.put("videoPath", "/video/" + code.toLowerCase(Locale.US));
        return item;
      }
      if (key.matches("anime-[a-z0-9-]+-e[0-9]+")) {
        int delimiter = key.lastIndexOf("-e");
        String slug = key.substring(6, delimiter);
        int episode = Integer.parseInt(key.substring(delimiter + 2));
        JSONObject item = new JSONObject();
        item.put("title", title == null ? "Anime episode " + episode : title);
        item.put("code", "EP " + episode);
        item.put("thumbnail", cover(slug));
        item.put("videoPath", "/video/anime/" + slug + "/e" + String.format(Locale.US, "black-clover".equals(slug) ? "%03d" : "%02d", episode));
        return item;
      }
    } catch (Exception ignored) { }
    return null;
  }

  // ───────────────────────── playback launch ─────────────────────────
  private String cloudKeyForItem(JSONObject item) {
    int season = item.optInt("season"), episode = item.optInt("episode");
    if (season > 0 && episode > 0) return "s" + season + "e" + episode;
    String path = item.optString("videoPath", "");
    if (path.startsWith("/video/anime/")) {
      String[] parts = path.split("/");
      if (parts.length == 5 && parts[4].matches("e[0-9]{1,3}")) {
        try { return "anime-" + parts[3] + "-e" + Integer.parseInt(parts[4].substring(1)); }
        catch (Exception ignored) { }
      }
    }
    return "";
  }

  private void launch(String url, String title, JSONObject item) {
    if (!url.startsWith("https://")) return;
    Intent intent = new Intent(this, PlayerActivity.class);
    intent.putExtra("url", url);
    intent.putExtra("title", title);
    if (item != null) {
      int season = item.optInt("season"), episode = item.optInt("episode");
      String path = item.optString("videoPath");
      if (season > 0 && episode > 0) intent.putExtra("cloudKey", "s" + season + "e" + episode);
      else if (path.startsWith("/video/anime/")) {
        String[] parts = path.split("/");
        if (parts.length == 5) {
          String slug = parts[3], e = parts[4];
          try { intent.putExtra("cloudKey", "anime-" + slug + "-e" + Integer.parseInt(e.substring(1))); }
          catch (Exception ignored) { }
        }
      }
      intent.putExtra("season", season);
      intent.putExtra("episode", episode);
    }
    JSONArray library = new JSONArray();
    for (JSONObject e : episodes) {
      int season = e.optInt("season"), episode = e.optInt("episode");
      String path = e.optString("videoPath", "");
      if (season <= 0 || episode <= 0 || !path.startsWith("/video/")) continue;
      JSONObject row = new JSONObject();
      try {
        row.put("season", season);
        row.put("episode", episode);
        row.put("title", e.optString("title", "Episode"));
        row.put("path", path);
        library.put(row);
      } catch (JSONException ignored) { }
    }
    intent.putExtra("episodeLibrary", library.toString());
    startActivity(intent);
  }
}
