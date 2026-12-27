# O C_A Totem salvou este jogador
scoreboard players add @s ca_totem_saves 1
effect give @s minecraft:absorption 30 2 true
effect give @s minecraft:strength 15 1 true
effect give @s minecraft:speed 15 1 true
effect give @s minecraft:fire_resistance 30 0 true
particle minecraft:totem_of_undying ~ ~1 ~ 0.6 0.8 0.6 0.3 80
playsound minecraft:item.totem.use master @s ~ ~ ~ 1 1
title @s title {"text":"C_A TOTEM!","color":"gold","bold":true}
title @s subtitle {"text":"O Cao Atrevido salvou-te!","color":"yellow"}
tellraw @s [{"text":"[C_A Totem] ","color":"gold","bold":true},{"text":"Salvou-te ","color":"yellow"},{"score":{"name":"@s","objective":"ca_totem_saves"},"color":"gold","bold":true},{"text":" vez(es).","color":"yellow"}]
advancement grant @s only ca_totem:salvou
