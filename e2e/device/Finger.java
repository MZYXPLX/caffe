import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;

/**
 * A finger that keeps its time: motion.mjs turns this into a jar and the phone runs it with app_process.
 * Every line of its file is a touch, "<ms> down|move|up <x> <y>". `input swipe` takes a quarter of a second
 * to start, so it can neither come back 120 ms later nor stop and turn. It says when each touch really went.
 * All by reflection: nothing of Android is needed to compile it.
 */
public final class Finger {
  public static void main(String[] args) throws Exception {
    List<String> lines = Files.readAllLines(Paths.get(args[0]));
    Class<?> clock = Class.forName("android.os.SystemClock");
    Method uptime = clock.getMethod("uptimeMillis");
    Method sleep = clock.getMethod("sleep", long.class);
    Class<?> motion = Class.forName("android.view.MotionEvent");
    Class<?> input = Class.forName("android.view.InputEvent");
    Method obtain = motion.getMethod("obtain", long.class, long.class, int.class, float.class, float.class, int.class);
    Method source = input.getMethod("setSource", int.class);
    Class<?> manager;
    try {
      manager = Class.forName("android.hardware.input.InputManagerGlobal");
    } catch (ClassNotFoundException before14) {
      manager = Class.forName("android.hardware.input.InputManager");
    }
    Object hands = manager.getDeclaredMethod("getInstance").invoke(null);
    Method inject = manager.getMethod("injectInputEvent", input, int.class);

    long start = (long) uptime.invoke(null) + 200;
    long down = start;
    StringBuilder said = new StringBuilder();
    for (String line : lines) {
      String[] part = line.trim().split("\\s+");
      if (part.length < 4) continue;
      long at = start + Math.round(Double.parseDouble(part[0]));
      for (long left; (left = at - (long) uptime.invoke(null)) > 0; ) sleep.invoke(null, left);
      long now = (long) uptime.invoke(null);
      int action = part[1].equals("down") ? 0 : part[1].equals("up") ? 1 : 2;
      if (action == 0) down = now;
      Object touch = obtain.invoke(null, down, now, action, Float.parseFloat(part[2]), Float.parseFloat(part[3]), 0);
      // SOURCE_TOUCHSCREEN, and without waiting for the app to take it.
      source.invoke(touch, 0x1002);
      inject.invoke(hands, touch, 0);
      said.append(now).append(' ').append(line.trim().substring(part[0].length() + 1)).append('\n');
    }
    System.out.print(said);
  }
}
