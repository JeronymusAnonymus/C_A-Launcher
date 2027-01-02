package pt.caostudios.caoatrevido.items;

import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.entity.player.PlayerInventory;
import net.minecraft.inventory.SimpleInventory;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.screen.GenericContainerScreenHandler;
import net.minecraft.screen.ScreenHandlerType;
import net.minecraft.screen.slot.SlotActionType;
import net.minecraft.server.network.ServerPlayerEntity;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.LiteralText;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Chest GUI (9x6) for /cao items. Clicks never move items directly:
 * left-click takes (OP = copy, owner = withdraw personal deposit),
 * right-click removes the entry (personal deposits are returned).
 *
 * <p>1.16.5 differences: {@code onSlotClick} returns ItemStack,
 * shift-click hook is {@code transferSlot} (renamed quickMove later),
 * {@code new LiteralText(...)}, plain SoundEvent fields.
 */
public final class ItemsScreenHandler extends GenericContainerScreenHandler {
    private final ItemCatalog catalog;
    private final ServerPlayerEntity viewer;
    private final SimpleInventory display;
    private List<ItemCatalog.Entry> entries = Collections.emptyList();
    private int page;

    public ItemsScreenHandler(int syncId, PlayerInventory playerInv, ItemCatalog catalog, ServerPlayerEntity viewer) {
        super(ScreenHandlerType.GENERIC_9X6, syncId, playerInv, new SimpleInventory(54), 6);
        this.catalog = catalog;
        this.viewer = viewer;
        this.display = (SimpleInventory) getInventory();
        refresh();
    }

    private boolean isOp() {
        return viewer.hasPermissionLevel(2);
    }

    private void refresh() {
        entries = catalog.visibleTo(viewer.getUuid());
        page = TakePolicy.clampPage(page, entries.size());
        for (int i = 0; i < 54; i++) display.setStack(i, ItemStack.EMPTY);
        int start = page * TakePolicy.PAGE_SIZE;
        for (int i = 0; i < TakePolicy.PAGE_SIZE && start + i < entries.size(); i++) {
            display.setStack(i, displayCopy(entries.get(start + i)));
        }
        int pages = TakePolicy.pageCount(entries.size());
        if (page > 0) display.setStack(45, nav(Items.ARROW, "◀ Página anterior"));
        display.setStack(49, nav(Items.BOOK,
                "Página " + (page + 1) + "/" + pages + " · " + entries.size() + " itens"));
        if (page < pages - 1) display.setStack(53, nav(Items.ARROW, "Página seguinte ▶"));
        sendContentUpdates();
    }

    private ItemStack nav(Item item, String name) {
        ItemStack s = new ItemStack(item);
        ItemCatalog.setName(s, new LiteralText(name).formatted(Formatting.AQUA, Formatting.BOLD));
        return s;
    }

    private ItemStack displayCopy(ItemCatalog.Entry entry) {
        ItemStack copy = entry.stack().copy();
        List<Text> lore = new ArrayList<Text>(ItemCatalog.loreLines(copy));
        boolean own = entry.scope() == TakePolicy.Scope.PERSONAL;
        lore.add(new LiteralText(own ? "★ O teu depósito" : "⚑ Lista do servidor (OP)")
                .formatted(own ? Formatting.GREEN : Formatting.LIGHT_PURPLE));
        lore.add(new LiteralText(isOp() ? "Clique: receber cópia · Clique direito: remover"
                        : own ? "Clique: levantar depósito" : "Só OP pode tirar este item")
                .formatted(Formatting.GRAY));
        ItemCatalog.setLore(copy, lore);
        return copy;
    }

    @Override
    public ItemStack onSlotClick(int slotIndex, int button, SlotActionType actionType, PlayerEntity player) {
        // Never let vanilla move stacks in this GUI.
        if (player != viewer || slotIndex < 0 || slotIndex >= 54) return ItemStack.EMPTY;
        if (slotIndex == 45 && page > 0) { page--; refresh(); return ItemStack.EMPTY; }
        if (slotIndex == 53 && page < TakePolicy.pageCount(entries.size()) - 1) {
            page++; refresh(); return ItemStack.EMPTY;
        }
        if (slotIndex >= TakePolicy.PAGE_SIZE) return ItemStack.EMPTY;
        int index = page * TakePolicy.PAGE_SIZE + slotIndex;
        if (index >= entries.size()) return ItemStack.EMPTY;
        ItemCatalog.Entry entry = entries.get(index);
        boolean own = entry.owner() != null && entry.owner().equals(viewer.getUuid());

        if (button == 1) { // right-click: remove
            if (!TakePolicy.canRemove(isOp(), entry.scope(), own)) {
                deny("Não podes remover este item.");
                return ItemStack.EMPTY;
            }
            catalog.remove(entry);
            if (entry.scope() == TakePolicy.Scope.PERSONAL) give(entry.stack().copy());
            viewer.sendMessage(new LiteralText("[C_A Items] Removido da lista.")
                    .formatted(Formatting.YELLOW), false);
            refresh();
            return ItemStack.EMPTY;
        }

        switch (TakePolicy.decide(isOp(), entry.scope(), own)) {
            case COPY:
                give(entry.stack().copy());
                viewer.sendMessage(new LiteralText("[C_A Items] Recebeste: ")
                        .append(entry.stack().getName()).formatted(Formatting.GREEN), false);
                sound();
                break;
            case WITHDRAW:
                catalog.remove(entry);
                give(entry.stack().copy());
                viewer.sendMessage(new LiteralText("[C_A Items] Depósito levantado.")
                        .formatted(Formatting.GREEN), false);
                sound();
                refresh();
                break;
            case DENY:
            default:
                deny("Só OP pode tirar itens da lista do servidor. "
                        + "Adiciona os teus com /cao items add main-hand-held-item");
                break;
        }
        return ItemStack.EMPTY;
    }

    private void give(ItemStack stack) {
        if (!viewer.giveItemStack(stack)) {
            viewer.dropItem(stack, false);
        }
    }

    private void deny(String msg) {
        viewer.sendMessage(new LiteralText("[C_A Items] " + msg).formatted(Formatting.RED), false);
        viewer.world.playSound(null, viewer.getBlockPos(),
                SoundEvents.BLOCK_NOTE_BLOCK_BASS, SoundCategory.PLAYERS, 0.6f, 0.7f);
    }

    private void sound() {
        viewer.world.playSound(null, viewer.getBlockPos(),
                SoundEvents.ENTITY_EXPERIENCE_ORB_PICKUP, SoundCategory.PLAYERS, 0.5f, 1.2f);
    }

    @Override
    public ItemStack transferSlot(PlayerEntity player, int slot) {
        return ItemStack.EMPTY;
    }

    @Override
    public boolean canUse(PlayerEntity player) {
        return true;
    }
}
