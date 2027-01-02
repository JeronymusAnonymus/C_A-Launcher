#!/bin/bash
# Build manual da variante 1.16.5 (o que foi realmente usado, 2 Jan 2027).
# Pre-requisitos em work/: jars descarregados por scripts/fetch.py
# (cliente 1.16.5 Mojang, yarn 1.16.5+build.10, intermediary 1.16.5,
#  fabric-api 0.42.0+1.16 + modulos, loader 0.14.25, libs do jogo,
#  jsr305 + annotations), JDK 8 em work/jdk8, JDK 21 e tiny-remapper.
# Passos: remapear cliente official->intermediary->named; remapear os
# modulos Fabric API intermediary->named; strip_param_ann.py nos jars
# de compilacao; javac 8; remapear mod named->intermediary; juntar
# fabric.mod.json. Ver GUIA-PT.txt (PROVAS) para os comandos exatos
# e logs/ para os resultados.
set -e
echo "Ver GUIA-PT.txt — build manual documentado, nao automatizado de ponta a ponta."
