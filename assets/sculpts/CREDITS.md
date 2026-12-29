# Трёхмерные модели InkLab

Файлы `male.glb` и `female.glb` содержат готовую геометрию в формате glTF 2.0. Модели подготовлены из открытой базовой сетки [MakeHuman](https://github.com/makehumancommunity/makehuman), версии `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`. Исходные данные опубликованы на условиях [CC0 1.0 Universal](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md), раздел C. В заголовках исходных файлов указаны Manuel Bastioni, Data Collection AB, Joel Palmius и Jonas Hauquier.

Из исходных форм собраны два взрослых персонажа. Для них изменена поза рук, добавлены спортивная одежда и причёски. Узлы `skin` имеют одинаковый порядок вершин и треугольников для переноса татуировки между персонажами. Единица длины равна метру, вертикальная ось Y, направление лица +Z. Высота до макушки без причёски равна 1,8 м.

## Воспроизведение геометрии

Для обычной сборки страницы эти действия не нужны. Чтобы заново сформировать сами GLB, используйте Python 3 и NumPy. Скопируйте следующие файлы из [исходного каталога MakeHuman](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) рядом с `build.py`, сохранив имена файлов без каталогов.

- `3dobjs/base.obj`
- `rigs/default_weights.mhw`
- `targets/macrodetails/caucasian-male-young.target`
- `targets/macrodetails/caucasian-female-young.target`
- `targets/macrodetails/african-male-young.target`
- `targets/macrodetails/african-female-young.target`
- `targets/macrodetails/universal-male-young-maxmuscle-averageweight.target`
- `targets/macrodetails/universal-female-young-maxmuscle-averageweight.target`

Выполните `python3 build.py`. Скрипт перезапишет оба GLB в этом каталоге.
