# C_A Totem — arranque / reload
scoreboard objectives add ca_totem_pop minecraft.used:minecraft.totem_of_undying "C_A Totem usado"
scoreboard objectives add ca_totem_saves dummy "Vezes salvo pelo C_A Totem"
scoreboard objectives add ca_totem_timer dummy
scoreboard players set #timer ca_totem_timer 0
tellraw @a [{"text":"[C_A Totem] ","color":"gold","bold":true},{"text":"Datapack carregado! Faz /function ca_totem:help","color":"yellow"}]
