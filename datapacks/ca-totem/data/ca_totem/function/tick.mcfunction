# 1) Detetar o pop ANTES de atualizar a tag de quem segura o C_A Totem
execute as @a[scores={ca_totem_pop=1..},tag=ca_totem_holding] at @s run function ca_totem:pop
execute as @a[scores={ca_totem_pop=1..}] run scoreboard players set @s ca_totem_pop 0
# 2) Quem segura o C_A Totem agora (mao principal ou secundaria)
tag @a remove ca_totem_holding
execute as @a if items entity @s weapon.mainhand minecraft:totem_of_undying[minecraft:custom_data~{ca_totem:1}] run tag @s add ca_totem_holding
execute as @a if items entity @s weapon.offhand minecraft:totem_of_undying[minecraft:custom_data~{ca_totem:1}] run tag @s add ca_totem_holding
# 3) Efeitos de segurar, renovados a cada segundo
scoreboard players add #timer ca_totem_timer 1
execute if score #timer ca_totem_timer matches 20.. run function ca_totem:holding
