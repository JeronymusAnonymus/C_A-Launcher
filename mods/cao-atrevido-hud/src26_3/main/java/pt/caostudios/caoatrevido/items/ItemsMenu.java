package pt.caostudios.caoatrevido.items;

import net.minecraft.ChatFormatting;
import net.minecraft.core.component.DataComponents;
import net.minecraft.network.chat.Component;
import net.minecraft.server.level.ServerPlayer;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.sounds.SoundSource;
import net.minecraft.util.Prediction;
import net.minecraft.world.SimpleContainer;
import net.minecraft.world.entity.player.Inventory;
import net.minecraft.world.entity.player.Player;
import net.minecraft.world.inventory.ChestMenu;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.inventory.MenuType;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.component.ItemLore;

import java.util.ArrayList;
import java.util.List;

/**
 * Chest GUI (9x6) for /cao items. Clicks never move items directly:
 * left-click takes (OP = copy, owner = withdraw personal deposit),
 * right-click removes the entry (personal deposits are returned).
 * Every catalog change is saved to {@code <world>/cao-items.json} at once.
 */
public final class ItemsMenu extends ChestMenu {
    private final ItemCatalog catalog;
    private final ServerPlayer viewer;
    private final SimpleContainer display;
    private List<ItemCatalog.Entry> entries = List.of();
    private int page;

    public ItemsMenu(int containerId, Inventory playerInv, ItemCatalog catalog, ServerPlayer viewer) {
        super(MenuType.GENERIC_9x6, containerId, playerInv, new SimpleContainer(54), 6);
        this.catalog = catalog;
        this.viewer = viewer;
        this.display = (SimpleContainer) getContainer();
        refresh();
    }

    private boolean isOp() {
        return CaoItems.isOp(viewer);
    }

    private void refresh() {
        entries = catalog.visibleTo(viewer.getUUID());
        page = TakePolicy.clampPage(page, entries.size());
        for (int i = 0; i < 54; i++) display.setItem(i, ItemStack.EMPTY);
        int start = page * TakePolicy.PAGE_SIZE;
        for (int i = 0; i < TakePolicy.PAGE_SIZE && start + i < entries.size(); i++) {
            display.setItem(i, displayCopy(entries.get(start + i)));
        }
        int pages = TakePolicy.pageCount(entries.size());
        if (page > 0) display.setItem(45, nav(Items.ARROW, "◀ Página anterior"));
        display.setItem(49, nav(Items.BOOK,
                "Página " + (page + 1) + "/" + pages + " · " + entries.size() + " itens"));
        if (page < pages - 1) display.setItem(53, nav(Items.ARROW, "Página seguinte ▶"));
        broadcastChanges();
    }

    private ItemStack nav(Item item, String name) {
        ItemStack s = new ItemStack(item);
        s.set(DataComponents.CUSTOM_NAME, Component.literal(name).withStyle(ChatFormatting.AQUA, ChatFormatting.BOLD));
        return s;
    }

    private ItemStack displayCopy(ItemCatalog.Entry entry) {
        ItemStack copy = entry.stack().copy();
        List<Component> lore = new ArrayList<>();
        ItemLore existing = copy.get(DataComponents.LORE);
        if (existing != null) lore.addAll(existing.lines());
        boolean own = entry.scope() == TakePolicy.Scope.PERSONAL;
        lore.add(Component.literal(own ? "★ O teu depósito" : "⚑ Lista do servidor (OP)")
                .withStyle(own ? ChatFormatting.GREEN : ChatFormatting.LIGHT_PURPLE));
        lore.add(Component.literal(isOp() ? "Clique: receber cópia · Clique direito: remover"
                        : own ? "Clique: levantar depósito" : "Só OP pode tirar este item")
                .withStyle(ChatFormatting.GRAY));
        copy.set(DataComponents.LORE, new ItemLore(lore));
        return copy;
    }

    @Override
    public void clicked(int slotIndex, int button, ContainerInput input, Player player) {
        // Never let vanilla move stacks in this GUI.
        if (player != viewer || slotIndex < 0 || slotIndex >= 54) return;
        if (slotIndex == 45 && page > 0) { page--; refresh(); return; }
        if (slotIndex == 53 && page < TakePolicy.pageCount(entries.size()) - 1) { page++; refresh(); return; }
        if (slotIndex >= TakePolicy.PAGE_SIZE) return;
        int index = page * TakePolicy.PAGE_SIZE + slotIndex;
        if (index >= entries.size()) return;
        ItemCatalog.Entry entry = entries.get(index);
        boolean own = entry.owner() != null && entry.owner().equals(viewer.getUUID());

        if (button == 1) { // right-click: remove
            if (!TakePolicy.canRemove(isOp(), entry.scope(), own)) {
                deny("Não podes remover este item.");
                return;
            }
            catalog.remove(entry);
            if (entry.scope() == TakePolicy.Scope.PERSONAL) give(entry.stack().copy());
            viewer.sendSystemMessage(Component.literal("[C_A Items] Removido da lista.").withStyle(ChatFormatting.YELLOW), false);
            refresh();
            return;
        }

        switch (TakePolicy.decide(isOp(), entry.scope(), own)) {
            case COPY -> {
                give(entry.stack().copy());
                viewer.sendSystemMessage(Component.literal("[C_A Items] Recebeste: ")
                        .append(entry.stack().getHoverName()).withStyle(ChatFormatting.GREEN), false);
                sound();
            }
            case WITHDRAW -> {
                catalog.remove(entry);
                give(entry.stack().copy());
                viewer.sendSystemMessage(Component.literal("[C_A Items] Depósito levantado.").withStyle(ChatFormatting.GREEN), false);
                sound();
                refresh();
            }
            case DENY -> deny("Só OP pode tirar itens da lista do servidor. "
                    + "Adiciona os teus com /cao items add main-hand-held-item");
        }
    }

    private void give(ItemStack stack) {
        if (!viewer.getInventory().add(stack) && !stack.isEmpty()) {
            viewer.drop(stack, false, Prediction.SERVER_ONLY);
        }
    }

    private void deny(String msg) {
        viewer.sendSystemMessage(Component.literal("[C_A Items] " + msg).withStyle(ChatFormatting.RED), false);
        viewer.level().playSound(null, viewer.blockPosition(),
                SoundEvents.NOTE_BLOCK_BASS.value(), SoundSource.PLAYERS, 0.6f, 0.7f);
    }

    private void sound() {
        viewer.level().playSound(null, viewer.blockPosition(),
                SoundEvents.EXPERIENCE_ORB_PICKUP, SoundSource.PLAYERS, 0.5f, 1.2f);
    }

    @Override
    public ItemStack quickMoveStack(Player player, int slot) {
        return ItemStack.EMPTY;
    }

    @Override
    public boolean stillValid(Player player) {
        return true;
    }
}
