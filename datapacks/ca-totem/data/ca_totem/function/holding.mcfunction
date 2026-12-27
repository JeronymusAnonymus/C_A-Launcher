scoreboard players set #timer ca_totem_timer 0
execute as @a[tag=ca_totem_holding] at @s run effect give @s minecraft:resistance 3 0 true
execute as @a[tag=ca_totem_holding] at @s run effect give @s minecraft:regeneration 3 0 true
execute as @a[tag=ca_totem_holding] at @s run particle minecraft:end_rod ~ ~1 ~ 0.4 0.6 0.4 0.02 6
