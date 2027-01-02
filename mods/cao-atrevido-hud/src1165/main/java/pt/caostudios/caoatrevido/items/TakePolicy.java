package pt.caostudios.caoatrevido.items;

/** Pure rules for who may take what from the /cao items chest. No Minecraft deps, unit-testable.
 *  Identical to the 1.20.1+ variant (already Java 8 compatible). */
public final class TakePolicy {
    public enum Scope { SERVER, PERSONAL }
    public enum Decision { COPY, WITHDRAW, DENY }

    public static final int PAGE_SIZE = 45;

    private TakePolicy() {}

    /**
     * OP (permission level 2+) may copy any entry.
     * A normal player may only withdraw their own personal entries
     * (the entry is removed, so deposit/withdraw can never duplicate).
     */
    public static Decision decide(boolean isOp, Scope scope, boolean isOwner) {
        if (isOp) return Decision.COPY;
        if (scope == Scope.PERSONAL && isOwner) return Decision.WITHDRAW;
        return Decision.DENY;
    }

    public static boolean canRemove(boolean isOp, Scope scope, boolean isOwner) {
        return isOp || (scope == Scope.PERSONAL && isOwner);
    }

    public static int pageCount(int entries) {
        if (entries <= 0) return 1;
        return (entries + PAGE_SIZE - 1) / PAGE_SIZE;
    }

    public static int clampPage(int page, int entries) {
        return Math.max(0, Math.min(page, pageCount(entries) - 1));
    }
}
