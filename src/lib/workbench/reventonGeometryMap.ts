import type { ReventonPartId } from './reventonDisassembly'

type Label = ReventonPartId extends `ReventonPart__${infer T}` ? T : never
type SeatSeam = `seat_${'left' | 'right'}__bolster`
type Fitting =
  'body__arch' | 'rear_bumper__back' | `${'front' | 'rear'}_bumper__${'grille' | 'panel'}`
type LampBack = `${'headlight' | 'taillight'}_${'left' | 'right'}__bucket`
type DoorMount = 'door_mount_left' | 'door_mount_right'
export type PartRange = readonly [
  first: number,
  end: number,
  part:
    Label | DoorMount | SeatSeam | Fitting | LampBack | 'v12_block__feed' | 'v12_plumbing__outlet',
]
interface FixedBatch {
  readonly triangles: number
  readonly spans: readonly PartRange[]
}

/**
 * Triangle intervals in the GLB index, first inclusive, end exclusive.
 * Each boundary follows a whole original VPB object, using source_nodes in
 * export order and subtracting the 207 duplicate faces removed on export.
 * Comments identify the first and last source objects, not a numeric range.
 * Unlisted spans stay on the shell. Both published geometry variants agree.
 */
export const fixedBatches: Readonly<Record<string, FixedBatch>> = {
  fixed__15023: {
    triangles: 231407,
    spans: [
      [0, 5754, 'cockpit_console'], // 23011 … 23037
      [7118, 7703, 'cockpit_console'], // 23045 … 23053
      [7736, 8024, 'steering_cluster'], // 23056 … 23059
      [8024, 8168, 'cockpit_console'], // 23060 … 23061
      [8276, 8340, 'cockpit_console'], // 23067
      [8412, 8470, 'cockpit_console'], // 23069
      [8470, 8774, 'seat_right'], // 23070 … 23071
      [8774, 9078, 'seat_left'], // 23073 … 23074
      [10310, 14222, 'front_hood'], // 23096
      [16563, 17166, 'cockpit_console'], // 23111 … 23122
      [17262, 17428, 'steering_cluster'], // 23126
      [17428, 18167, 'cockpit_console'], // 23129 … 23132
      [18167, 18211, 'seat_right'], // 23145 … 23158
      [18211, 18255, 'seat_left'], // 23167 … 23180
      [18263, 18291, 'cockpit_console'], // 23238 … 23239
      [18291, 18331, 'steering_cluster'], // 23240
      [18331, 18475, 'cockpit_console'], // 23241
      [18475, 18575, 'windshield'], // 23244
      [18575, 18831, 'cockpit_console'], // 23245
      [20984, 21694, 'cockpit_console'], // 23259 … 23262
      [22283, 24451, 'cockpit_console'], // 23269 … 23272
      [25106, 25110, 'cockpit_console'], // 23276
      [25130, 25696, 'cockpit_console'], // 23278 … 23279
      [26864, 27320, 'cockpit_console'], // 23283 … 23284
      [27320, 28578, 'steering_cluster'], // 23285 … 23286
      [29058, 29618, 'steering_cluster'], // 23289
      [29618, 29762, 'cockpit_console'], // 23290
      [29762, 30460, 'steering_cluster'], // 23291
      [31061, 33229, 'cockpit_console'], // 23293 … 23296
      [33373, 36263, 'windshield'], // 23299
      [36263, 36359, 'cockpit_console'], // 23302
      [36853, 37261, 'cockpit_console'], // 23305
      [38806, 40190, 'windshield'], // 23311
      [40216, 47779, 'steering_cluster'], // 23314 … 23315
      [48103, 49487, 'steering_cluster'], // 23332
      [49631, 49823, 'cockpit_console'], // 23335 … 23336
      [49823, 49827, 'seat_right'], // 23371 … 23373
      [49827, 49831, 'seat_left'], // 23407 … 23409
      [49835, 49839, 'steering_cluster'], // 23432
      [49847, 49851, 'cockpit_console'], // 23531 … 23532
      [49851, 49853, 'steering_cluster'], // 23538
      [49853, 49857, 'cockpit_console'], // 23541 … 23542
      [49857, 49863, 'front_hood'], // 23571 … 23573
      [49863, 50007, 'taillight_right'], // 23585 … 23593
      [50007, 50151, 'taillight_left'], // 23605 … 23613
      // The two plate lights and both sockets stay on the underside of the fixed lip.
      [50623, 50630, 'engine_shroud_right'], // 23754
      [50634, 50636, 'engine_shroud_right'], // 23757
      [50636, 50704, 'body__arch'], // 23758
      [50704, 50712, 'engine_shroud_left'], // 23759
      [50712, 50719, 'engine_shroud_right'], // 23760
      [50719, 50726, 'engine_shroud_left'], // 23761
      [50726, 50822, 'engine_shroud_right'], // 23762 … 23764
      [50822, 51482, 'v12_block'], // 23767
      [51482, 51522, 'v12_intake'], // 23768 … 23771
      [51522, 51850, 'v12_block'], // 23773 … 23775
      [51850, 52974, 'v12_intake'], // 23776 … 23812
      [52974, 53430, 'v12_block'], // 23822 … 23824
      [53430, 53523, 'engine_shroud_right'], // 23825 … 23832
      [53523, 53739, 'v12_block'], // 23833
      [53739, 57011, 'v12_intake'], // 23840 … 23841
      [57011, 57025, 'engine_shroud_left'], // 23842
      [57025, 57233, 'v12_intake'], // 23843 … 23849
      [57233, 57479, 'v12_block'], // 23850
      [57479, 57619, 'engine_shroud_right'], // 23851
      [57619, 57763, 'v12_block'], // 23852
      [57763, 59851, 'v12_intake'], // 23854 … 23855
      [59851, 61167, 'v12_block'], // 23856 … 23879
      [61167, 62575, 'v12_intake'], // 23880 … 23881
      [62575, 63585, 'v12_block'], // 23888 … 23889
      [63585, 65663, 'v12_intake'], // 23890 … 23905
      [65663, 66187, 'v12_block'], // 23908 … 23909
      [66187, 68297, 'v12_intake'], // 23910 … 23927
      [68297, 70221, 'v12_block'], // 23928 … 23953
      [70221, 74993, 'v12_intake'], // 23959 … 23964
      [74993, 75105, 'engine_shroud_right'], // 23966
      [75105, 75329, 'engine_shroud_left'], // 23967 … 23968
      [75329, 75441, 'engine_shroud_right'], // 23969
      [75441, 75481, 'engine_shroud_left'], // 23974
      [75481, 75823, 'engine_shroud_right'], // 23975 … 23977
      [75823, 76125, 'engine_shroud_left'], // 23978 … 23979
      [76125, 76235, 'engine_shroud_right'], // 23980
      [76235, 76675, 'v12_block'], // 23982 … 23988
      [76675, 76785, 'engine_shroud_left'], // 23990
      [76785, 76895, 'engine_shroud_right'], // 23992
      [76895, 77197, 'engine_shroud_left'], // 23994 … 23995
      [77197, 77499, 'engine_shroud_right'], // 23996 … 23997
      [77499, 78379, 'engine_shroud_left'], // 23998 … 24012
      [78379, 79231, 'engine_shroud_right'], // 24014 … 24025
      [80112, 80298, 'engine_shroud_right'], // 24039
      [80298, 80484, 'engine_shroud_left'], // 24040
      [80484, 80770, 'engine_shroud_right'], // 24041
      [80770, 81056, 'engine_shroud_left'], // 24042
      [81056, 81256, 'engine_shroud_right'], // 24043 … 24044
      [81256, 81456, 'engine_shroud_left'], // 24045 … 24046
      [81456, 82060, 'v12_intake'], // 24055 … 24058
      [82060, 82664, 'v12_block'], // 24079 … 24082
      [82664, 83100, 'front_bay'], // 24084 … 24091
      [83652, 83660, 'front_bay'], // 24094 … 24097
      [83948, 89480, 'front_bay'], // 24102 … 24103
      [89622, 90318, 'v12_block'], // 24113 … 24124
      [90318, 90334, 'v12_intake'], // 24127
      [90334, 92830, 'engine_shroud_right'], // 24135
      [92830, 93550, 'v12_block'], // 24137 … 24148
      [93550, 95278, 'engine_shroud_left'], // 24174
      [95278, 97582, 'engine_shroud_right'], // 24175
      [97582, 98357, 'v12_block'], // 24178 … 24182
      [98357, 100877, 'v12_intake'], // 24184 … 24187
      [100877, 101968, 'v12_block'], // 24188 … 24194
      [101968, 104272, 'engine_shroud_left'], // 24195
      [104272, 104404, 'v12_block'], // 24196 … 24206
      [104404, 106924, 'front_bay'], // 24208
      [107468, 108260, 'front_bay'], // 24211
      [108260, 108692, 'taillight_right'], // 24219 … 24227
      [108692, 109124, 'taillight_left'], // 24231 … 24239
      [109124, 109361, 'side_skirt_right'], // 24240 … 35004
      [109361, 111860, 'front_bay'], // 24242 … 24244
      [111860, 112663, 'radiator_right'], // 24246 … 24250
      [113943, 114595, 'radiator_left'], // 24309 … 24310
      [114595, 115247, 'radiator_right'], // 24311 … 24312
      [115247, 115897, 'front_bumper__panel'], // 24313
      [115897, 119505, 'front_bumper__grille'], // 24314 … 24329
      [119505, 119647, 'side_skirt_left'], // 35272 … 35329
      [119647, 119767, 'v12_plumbing__outlet'], // 24332 … 24333
      [123421, 123445, 'rear_diffuser'], // 24354
      [123445, 123791, 'rear_bumper__back'], // 24355
      [123791, 124175, 'v12_intake'], // 24435 … 24466
      [124175, 124991, 'v12_block'], // 24471 … 24505
      [124996, 125001, 'engine_shroud_left'], // 24510
      [125001, 125090, 'engine_shroud_right'], // 24511
      [125090, 125179, 'engine_shroud_left'], // 24513
      [125179, 126151, 'front_bay'], // 24525 … 24527
      [126842, 135273, 'front_bay'], // 24529 … 24532
      [135273, 138151, 'v12_block'], // 24543 … 24565
      [138151, 139031, 'v12_intake'], // 24571 … 24578
      [139031, 139715, 'v12_block'], // 24582 … 24585
      [139715, 140277, 'engine_shroud_right'], // 24586
      [140277, 140663, 'v12_block'], // 24587
      [141003, 144263, 'v12_intake'], // 24598 … 24621
      [144263, 144615, 'v12_block'], // 24623 … 24624
      [144615, 145021, 'engine_shroud_right'], // 24627
      [145021, 149274, 'v12_block'], // 24628 … 24672
      [150910, 150958, 'v12_block'], // 24706
      [150958, 151702, 'v12_intake'], // 24716 … 24748
      [151702, 152566, 'v12_block'], // 24751 … 24752
      [152566, 154698, 'v12_intake'], // 24757 … 24762
      [154698, 154912, 'v12_block'], // 24845 … 24848
      [155052, 155055, 'side_skirt_left'], // 24873
      [155106, 155169, 'front_bumper__panel'], // 24880
      [155309, 155317, 'intake_right'], // 24884
      [155317, 155325, 'intake_left'], // 24885
      [155361, 155363, 'engine_shroud_right'], // 24900
      [155363, 155367, 'v12_block'], // 24901 … 24902
      [155367, 155475, 'front_bay'], // 24903 … 24904
      [155475, 162090, 'intake_left'], // 24907
      [170368, 176983, 'intake_right'], // 24916
      [177445, 177523, 'cockpit_console'], // 24949
      [178625, 178909, 'front_bumper'], // 24952 … 24955
      [178909, 178975, 'taillight_left__bucket'], // 24957
      [178975, 179041, 'taillight_right__bucket'], // 24958
      [179041, 179345, 'rear_bumper__panel'], // 24959
      [179345, 179577, 'radiator_left'], // 24988
      [179577, 179809, 'radiator_right'], // 24990
      [179809, 180545, 'radiator_left'], // 24994
      [180545, 181281, 'radiator_right'], // 24995
      [181281, 181341, 'radiator_left'], // 24996
      [181341, 181401, 'radiator_right'], // 24997
      [181401, 181464, 'radiator_left'], // 24998
      [181464, 182007, 'radiator_right'], // 24999 … 25002
      [182007, 182487, 'radiator_left'], // 25003 … 25005
      [182487, 183127, 'radiator_right'], // 25006 … 25009
      [183127, 183447, 'radiator_left'], // 25010 … 25011
      [183447, 183607, 'radiator_right'], // 25012
      [183607, 184087, 'radiator_left'], // 25013 … 25015
      [184087, 184111, 'radiator_right'], // 25016
      [184111, 184211, 'radiator_left'], // 25017
      [184211, 184597, 'radiator_right'], // 25020 … 25021
      [184597, 184621, 'radiator_left'], // 25022
      [184621, 184689, 'v12_plumbing__outlet'], // 25028
      [184876, 184900, 'rear_diffuser'], // 25040
      [184900, 184978, 'headlight_left__bucket'], // 25045
      [184978, 185056, 'headlight_right__bucket'], // 25046
      [185235, 186861, 'v12_plumbing__outlet'], // 25057
      [186861, 187039, 'front_bay'], // 25058
      [187039, 187129, 'headlight_left__bucket'], // 25059
      [187129, 187219, 'headlight_right__bucket'], // 25060
      [187219, 187259, 'front_bumper__panel'], // 25061
      [187259, 187271, 'front_bay'], // 25064 … 25065
      [187271, 187511, 'steering_cluster'], // 25070
      [188083, 188085, 'cockpit_console'], // 25080
      [188085, 190697, 'headlight_left'], // 25083 … 25085
      [190697, 193309, 'headlight_right'], // 25086 … 25088
      [193615, 194331, 'windshield'], // 25097
      [194331, 194475, 'engine_shroud_right'], // 25098 … 25099
      [194475, 194619, 'engine_shroud_left'], // 25100 … 25101
      [195105, 195211, 'windshield'], // 25106
      [195211, 195289, 'engine_shroud_right'], // 25109
      [195289, 195367, 'engine_shroud_left'], // 25110
      [195367, 197046, 'windshield'], // 25119 … 25130
      [197046, 197231, 'taillight_right__bucket'], // 25131
      [197231, 198869, 'windshield'], // 25134 … 25138
      [198869, 199054, 'taillight_left__bucket'], // 25140
      [199054, 199723, 'windshield'], // 25141 … 25150
      [199723, 200777, 'suspension_front_right'], // 25625 … 25626
      [200777, 201831, 'suspension_front_left'], // 25627 … 25628
      [201831, 210495, 'suspension_front_right'], // 25629 … 25659
      [210495, 219159, 'suspension_front_left'], // 25660 … 25690
      [219159, 219375, 'suspension_front_right'], // 25691
      [219375, 219591, 'suspension_front_left'], // 25692
      [219591, 220405, 'suspension_front_right'], // 25693
      [220405, 221219, 'suspension_front_left'], // 25694
      [221219, 221564, 'suspension_front_right'], // 25695
      [221564, 221909, 'suspension_front_left'], // 25696
      [221909, 223132, 'suspension_rear_left'], // 25697 … 25698
      [223132, 224355, 'suspension_rear_right'], // 25699 … 25700
      [224355, 224607, 'suspension_rear_left'], // 25701
      [224607, 224859, 'suspension_rear_right'], // 25702
      [224859, 227315, 'suspension_rear_left'], // 25703 … 25711
      [227315, 229771, 'suspension_rear_right'], // 25712 … 25720
      [229771, 230589, 'suspension_rear_left'], // 25721 … 25722
      [230589, 231407, 'suspension_rear_right'], // 25724 … 25725
    ],
  },
  fixed__15103: {
    triangles: 4076,
    spans: [
      [4, 4076, 'windshield'], // 25155
    ],
  },
  fixed__15331: {
    triangles: 2287,
    spans: [
      [0, 288, 'cockpit_console'], // 23242 … 23243
      [590, 1650, 'body__arch'], // 24890
      [1650, 1727, 'quarter_window_left'], // 24923
      [1727, 1804, 'quarter_window_right'], // 24926
      [1804, 2158, 'windshield'], // 24929
      [2270, 2287, 'side_skirt_right'], // 25049
    ],
  },
  fixed__15651: {
    triangles: 12236,
    spans: [
      [0, 4944, 'v12_block'], // 23766 … 24183
      [4944, 7622, 'rear_diffuser'], // 24518 … 24520
      [7622, 7906, 'front_bumper__panel'], // 25037
      [7906, 8585, 'side_skirt_left'], // 25039
      [8585, 8708, 'intake_right'], // 25053
      [8708, 8827, 'intake_left'], // 25108
      [8827, 10473, 'headlight_right'], // 25111
      [10473, 12119, 'headlight_left'], // 25118
      [12119, 12178, 'intake_left'], // 25142
      [12178, 12236, 'intake_right'], // 25143
    ],
  },
  fixed__15731: {
    triangles: 325635,
    spans: [
      [0, 945, 'v12_block'], // 23817 … 23882
      [945, 1111, 'engine_shroud_right'], // 23970
      [1111, 1277, 'engine_shroud_left'], // 23971
      [1277, 1443, 'engine_shroud_right'], // 23972
      [1443, 1911, 'engine_shroud_left'], // 23973 … 24047
      [1911, 2197, 'engine_shroud_right'], // 24048
      [2197, 2356, 'engine_shroud_left'], // 24049
      [2356, 2515, 'engine_shroud_right'], // 24050
      [2515, 4051, 'v12_block'], // 24054 … 24774
      [4051, 4090, 'intake_left'], // 24888
      [4090, 4129, 'intake_right'], // 24889
      [4129, 221505, 'rear_bumper'], // 24905 … 24906
      [221505, 297381, 'front_bumper'], // 24917 … 24920
      [297381, 297391, 'radiator_right'], // 24960
      [297391, 297441, 'radiator_left'], // 24961 … 24965
      [297441, 297481, 'radiator_right'], // 24966 … 24969
      [297481, 297501, 'radiator_left'], // 24970 … 24971
      [297501, 297511, 'radiator_right'], // 24972
      [297511, 297531, 'radiator_left'], // 24973 … 24974
      [297531, 297581, 'radiator_right'], // 24975 … 24979
      [297581, 297591, 'radiator_left'], // 24980
      [297591, 297601, 'radiator_right'], // 24981
      [297601, 297611, 'radiator_left'], // 24982
      [297611, 297621, 'radiator_right'], // 24983
      [297621, 297631, 'radiator_left'], // 24984
      [297631, 297641, 'radiator_right'], // 24985
      [297641, 298685, 'radiator_left'], // 24986 … 24989
      [298685, 300357, 'radiator_right'], // 24991 … 25018
      [300357, 301577, 'rear_bumper'], // 37410 … 37416
      [301577, 311137, 'headlight_left'], // 25084
      [311137, 320697, 'headlight_right'], // 25087
      [320697, 324769, 'intake_right'], // 25121 … 25151
      [324769, 325635, 'intake_left'], // 25154
    ],
  },
  fixed__16262: {
    triangles: 26085,
    spans: [
      [480, 9588, 'cockpit_console'], // 23127
      [9588, 9700, 'steering_cluster'], // 23300 … 23301
      [9700, 9892, 'engine_shroud_right'], // 23981
      [9892, 10660, 'v12_block'], // 23983 … 23989
      [10660, 10852, 'engine_shroud_left'], // 23991
      [10852, 11044, 'engine_shroud_right'], // 23993
      [11044, 12580, 'engine_shroud_left'], // 23999 … 24013
      [12580, 13540, 'engine_shroud_right'], // 24015 … 24023
      [14308, 14398, 'radiator_right'], // 24285
      [14398, 14686, 'radiator_left'], // 24286 … 24288
      [14686, 14974, 'radiator_right'], // 24289 … 24291
      [14974, 16632, 'radiator_left'], // 24292 … 24296
      [16632, 18200, 'radiator_right'], // 24301 … 24304
      [19814, 22725, 'rear_bumper'], // 24356 … 24358
      [22725, 24573, 'v12_intake'], // 24770 … 24868
      [24573, 24935, 'radiator_left'], // 25026
      [24935, 25297, 'radiator_right'], // 25027
    ],
  },
  fixed__16339: {
    triangles: 786,
    spans: [
      [0, 786, 'rear_bumper'], // 25054
    ],
  },
  fixed__16416: {
    triangles: 25390,
    spans: [
      [31, 8464, 'cockpit_console'], // 23131 … 23137
      [9756, 14351, 'cockpit_console'], // 23139 … 23303
      [14747, 14961, 'side_skirt_right'], // 24521
      [14961, 15175, 'side_skirt_left'], // 24522
      [15175, 17097, 'taillight_left'], // 24523
      [17097, 19019, 'taillight_right'], // 24524
      [19050, 20732, 'seat_left'], // 25072
      [20732, 22414, 'seat_right'], // 25073
      [22414, 25390, 'steering_cluster'], // 25074
    ],
  },
  fixed__16496: {
    triangles: 14560,
    spans: [
      [0, 6912, 'taillight_right'], // 24359 … 24376
      [6912, 13824, 'taillight_left'], // 24387 … 24404
      [13824, 14192, 'headlight_right'], // 24415 … 24422
      [14192, 14560, 'headlight_left'], // 24423 … 24430
    ],
  },
  fixed__16724: {
    triangles: 68,
    spans: [
      [0, 34, 'taillight_right'], // 24216 … 24218
      [34, 68, 'taillight_left'], // 24228 … 24230
    ],
  },
  fixed__16801: {
    triangles: 8352,
    spans: [
      [0, 38, 'taillight_right'], // 23580
      [38, 76, 'taillight_left'], // 23600
      [76, 3324, 'headlight_right'], // 23622 … 23645
      [3324, 6572, 'headlight_left'], // 23654 … 23677
      [6750, 7038, 'taillight_right'], // 23700 … 23717
      [7038, 7326, 'taillight_left'], // 23736 … 23753
      [7326, 7391, 'taillight_right'], // 24212
      [7391, 7456, 'taillight_left'], // 24214
      [7504, 7928, 'headlight_right'], // 25112
      [7928, 8352, 'headlight_left'], // 25117
    ],
  },
  fixed__16878: {
    triangles: 1024,
    spans: [
      [0, 184, 'taillight_right'], // 23574 … 23584
      [184, 368, 'taillight_left'], // 23594 … 23604
      [368, 656, 'taillight_right'], // 23682 … 23699
      [656, 944, 'taillight_left'], // 23718 … 23735
      [944, 984, 'taillight_right'], // 24213
      [984, 1024, 'taillight_left'], // 24215
    ],
  },
  fixed__16957: {
    triangles: 336,
    spans: [
      [184, 260, 'taillight_left'], // 25043
      [260, 336, 'taillight_right'], // 25044
    ],
  },
  fixed__17187: {
    triangles: 5760,
    spans: [
      [0, 2880, 'taillight_right'], // 24378 … 24386
      [2880, 5760, 'taillight_left'], // 24406 … 24414
    ],
  },
  fixed__17415: {
    triangles: 330,
    spans: [
      [0, 165, 'taillight_right'], // 24377
      [165, 330, 'taillight_left'], // 24405
    ],
  },
  fixed__17643: {
    triangles: 1732,
    spans: [
      [0, 96, 'headlight_right'], // 23614 … 23621
      [96, 192, 'headlight_left'], // 23646 … 23653
      [192, 962, 'headlight_right'], // 25113 … 25114
      [962, 1732, 'headlight_left'], // 25115 … 25116
    ],
  },
  fixed__17720: {
    triangles: 900,
    spans: [
      [0, 450, 'headlight_left'], // 62304
      [450, 900, 'headlight_right'], // 37822
    ],
  },
  fixed__17948: {
    triangles: 4070,
    spans: [
      [0, 572, 'v12_block'], // 24077 … 24078
      [572, 3174, 'v12_plumbing'], // 24545 … 24625
      [3174, 3622, 'suspension_rear_left'], // 25723
      [3622, 4070, 'suspension_rear_right'], // 25726
    ],
  },
  fixed__18029: {
    triangles: 57501,
    spans: [
      [212, 2628, 'v12_block'], // 24059 … 24074
      [2628, 2852, 'door_mount_right'], // 24252
      [2852, 3220, 'door_mount_left'], // 24256 … 24258
      [3220, 3364, 'door_mount_right'], // 24259
      [5288, 5948, 'radiator_left'], // 24297 … 24300
      [5948, 6608, 'radiator_right'], // 24305 … 24308
      [6608, 6640, 'v12_intake'], // 24433 … 24434
      [6886, 8176, 'v12_block'], // 24537 … 24580
      [8176, 8800, 'v12_intake'], // 24581 … 24584
      [8800, 9178, 'v12_block'], // 24588
      [9178, 13720, 'v12_intake'], // 24592 … 24645
      [13720, 14578, 'v12_block'], // 24655 … 24666
      [14578, 16230, 'v12_intake'], // 24673 … 24674
      [16230, 24160, 'v12_block'], // 24687 … 24739
      [24160, 42540, 'v12_intake'], // 24787 … 24866
      [42540, 53671, 'v12_block'], // 24869
      [53671, 53875, 'door_mount_left'], // 25055
      [53875, 54079, 'door_mount_right'], // 25056
      [54079, 57501, 'intake_right'], // 25133 … 25139
    ],
  },
  fixed__18190: {
    triangles: 586,
    spans: [
      [0, 77, 'side_skirt_right'], // 34989
      [77, 176, 'side_skirt_left'], // 35271 … 24331
      [176, 381, 'radiator_right'], // 37411 … 37413
      [381, 586, 'radiator_left'], // 37417 … 37419
    ],
  },
  fixed__18270: {
    triangles: 158,
    spans: [
      [0, 158, 'fuel_cap'], // 25132
    ],
  },
  fixed__18347: {
    triangles: 64,
    spans: [
      [0, 64, 'intake_right'], // 25145
    ],
  },
  fixed__18424: {
    triangles: 7022,
    spans: [
      [0, 432, 'cockpit_console'], // 23031
      [432, 554, 'steering_cluster'], // 23055
      [554, 3578, 'cockpit_console'], // 23116 … 23318
      [3578, 3788, 'steering_cluster'], // 23319
      [3788, 5996, 'cockpit_console'], // 23320 … 23331
      [5996, 6976, 'steering_cluster'], // 25069
      [6976, 7022, 'windshield'], // 25079
    ],
  },
  fixed__18501: {
    triangles: 12346,
    spans: [
      [90, 8344, 'steering_cluster'], // 23081 … 23083
    ],
  },
  fixed__18581: {
    triangles: 26702,
    spans: [
      [0, 1888, 'cockpit_console'], // 24927
      [18224, 19107, 'cockpit_console'], // 24936
      [24986, 26702, 'cockpit_console'], // 24942
    ],
  },
  fixed__18661: {
    triangles: 24957,
    spans: [
      [0, 8569, 'steering_cluster'], // 23236 … 23237
      [8569, 16711, 'seat_left'], // 25067
      [16711, 24853, 'seat_right'], // 25068
      [24853, 24957, 'steering_cluster'], // 25158 … 25159
    ],
  },
  fixed__18821: {
    triangles: 2980,
    spans: [
      [0, 25, 'seat_right__bolster'], // 23143
      [25, 73, 'seat_right'], // 23144
      [73, 156, 'seat_right__bolster'], // 23146 … 23147
      [156, 264, 'seat_right'], // 23148 … 23149
      [264, 440, 'seat_right__bolster'], // 23150 … 23151
      [440, 538, 'seat_right'], // 23152 … 23153
      [538, 714, 'seat_right__bolster'], // 23154 … 23155
      [714, 782, 'seat_right'], // 23156 … 23159
      [782, 840, 'seat_right__bolster'], // 23160
      [840, 938, 'seat_right'], // 23161 … 23163
      [938, 976, 'seat_left'], // 23164
      [976, 1001, 'seat_left__bolster'], // 23165
      [1001, 1049, 'seat_left'], // 23166
      [1049, 1132, 'seat_left__bolster'], // 23168 … 23169
      [1132, 1240, 'seat_left'], // 23170 … 23171
      [1240, 1416, 'seat_left__bolster'], // 23172 … 23173
      [1416, 1514, 'seat_left'], // 23174 … 23175
      [1514, 1690, 'seat_left__bolster'], // 23176 … 23177
      [1690, 1758, 'seat_left'], // 23178 … 23181
      [1758, 1816, 'seat_left__bolster'], // 23182
      [1816, 1876, 'seat_left'], // 23183 … 23184
      [2058, 2484, 'cockpit_console'], // 23191 … 23198
    ],
  },
  fixed__18901: {
    triangles: 136,
    spans: [
      [0, 136, 'steering_cluster'], // 25071
    ],
  },
  fixed__18981: {
    triangles: 808,
    spans: [
      [0, 7, 'cockpit_console'], // 23063
      [7, 11, 'steering_cluster'], // 23337 … 23338
      [11, 145, 'seat_right'], // 23339 … 23370
      [145, 149, 'seat_right__bolster'], // 23372 … 23374
      [149, 284, 'seat_left'], // 23375 … 23406
      [284, 288, 'seat_left__bolster'], // 23408 … 23410
      [288, 302, 'steering_cluster'], // 23411
      [302, 334, 'cockpit_console'], // 23412 … 23418
      [374, 378, 'steering_cluster'], // 23430
      [378, 382, 'cockpit_console'], // 23431
      [726, 738, 'cockpit_console'], // 23521 … 23526
      [738, 740, 'steering_cluster'], // 23527
      [740, 752, 'cockpit_console'], // 23528 … 23535
      [752, 756, 'steering_cluster'], // 23536 … 23537
      [756, 774, 'cockpit_console'], // 23539 … 23549
      [774, 788, 'steering_cluster'], // 23550 … 23556
      [792, 806, 'cockpit_console'], // 23559 … 23568
      [806, 808, 'steering_cluster'], // 23569 … 23570
    ],
  },
  fixed__19061: {
    triangles: 112,
    spans: [
      [0, 104, 'steering_cluster'], // 23109 … 23110
      [104, 112, 'cockpit_console'], // 25077
    ],
  },
  // The plate lighting assembly is mounted beneath the fixed lip.
  // Keep the full source check even though no subrange now moves.
  fixed__19528: { triangles: 166, spans: [] },
  fixed__19691: {
    triangles: 10704,
    spans: [
      [0, 5352, 'seat_right'], // 23072
      [5352, 10704, 'seat_left'], // 23075
    ],
  },
  fixed__19771: {
    triangles: 12594,
    spans: [
      [0, 12594, 'cockpit_console'], // 24950 … 25160
    ],
  },
  fixed__19851: {
    triangles: 7764,
    spans: [
      [1914, 3298, 'cockpit_console'], // 23135
      [3298, 6708, 'steering_cluster'], // 23141 … 23142
    ],
  },
  fixed__19931: {
    triangles: 364,
    spans: [
      [0, 183, 'headlight_left'], // 25089
      [183, 364, 'headlight_right'], // 25090
    ],
  },
  fixed__20159: {
    triangles: 44811,
    spans: [
      [548, 3090, 'side_skirt_left'], // 24872
      [31917, 32313, 'intake_right'], // 25029
      [32313, 36880, 'front_bumper'], // 25030
      [36880, 40394, 'rear_bumper'], // 25031
      [40394, 41723, 'front_hood'], // 25066
      [41723, 41846, 'front_bumper'], // 25093
      [41846, 42246, 'intake_left'], // 25107
      [42246, 44811, 'side_skirt_right'], // 25156
    ],
  },
  fixed__20434: {
    triangles: 214,
    spans: [],
  },
  fixed__20664: {
    triangles: 1598,
    spans: [
      [0, 1598, 'front_bumper'], // 37834 … 37835
    ],
  },
  fixed__20744: {
    triangles: 955,
    spans: [
      [0, 358, 'v12_block'], // 24112
      [358, 669, 'radiator_right'], // 24247 … 24249
      [669, 955, 'radiator_left'], // 25019
    ],
  },
  fixed__20824: {
    triangles: 4,
    spans: [
      [0, 4, 'v12_intake'], // 24897 … 24898
    ],
  },
  fixed__20904: {
    triangles: 16143,
    spans: [
      [0, 6979, 'v12_block'], // 23765 … 24750
      [6979, 16143, 'v12_intake'], // 24753 … 24764
    ],
  },
  fixed__21064: {
    triangles: 20,
    spans: [
      [0, 20, 'engine_shroud_left'], // 24891 … 24899
    ],
  },
  fixed__21144: {
    triangles: 1608,
    spans: [
      [0, 1608, 'v12_block'], // 24108 … 24176
    ],
  },
  fixed__21224: {
    triangles: 4812,
    spans: [
      [0, 2028, 'v12_block'], // 24806 … 24808
      [2028, 4812, 'v12_intake'], // 24817 … 24832
    ],
  },
  fixed__21305: {
    triangles: 2420,
    spans: [
      [0, 2420, 'v12_block'], // 23883 … 24160
    ],
  },
  fixed__21384: {
    triangles: 8397,
    spans: [
      [260, 596, 'v12_intake'], // 23853
      [596, 5292, 'v12_block'], // 24109 … 24167
      [5292, 5580, 'v12_intake'], // 24168
      [5580, 6156, 'v12_block'], // 24177 … 24207
      [6156, 6817, 'radiator_right'], // 24245
      [6817, 6991, 'radiator_left'], // 24992
      [6991, 7165, 'radiator_right'], // 24993
      [7165, 7813, 'radiator_left'], // 25025
      [7813, 8157, 'v12_block__feed'], // 25041
      [8157, 8277, 'engine_shroud_left'], // 25095
      [8277, 8397, 'engine_shroud_right'], // 25096
    ],
  },
  fixed__21464: {
    triangles: 9400,
    spans: [
      [0, 228, 'v12_block'], // 23906
      [964, 1828, 'v12_intake'], // 24467 … 24470
      [1828, 4372, 'v12_block'], // 24488 … 24535
      [4372, 4544, 'v12_intake'], // 24549
      [4544, 5090, 'v12_block'], // 24551 … 24561
      [5090, 7770, 'v12_intake'], // 24566 … 24652
      [7770, 9290, 'v12_block'], // 24659 … 24799
      [9290, 9400, 'v12_intake'], // 25034
    ],
  },
  fixed__21545: {
    triangles: 328,
    spans: [
      [0, 328, 'v12_block'], // 23772 … 23774
    ],
  },
  fixed__21625: {
    triangles: 16791,
    spans: [
      [0, 5456, 'v12_intake'], // 23813 … 23816
      [5456, 12277, 'v12_block'], // 23818 … 23958
      [12277, 12405, 'engine_shroud_left'], // 24134
      [12405, 14639, 'v12_block'], // 24155 … 24164
      [14639, 15503, 'v12_intake'], // 24539 … 24646
      [16167, 16791, 'v12_intake'], // 24857 … 24860
    ],
  },
  fixed__21705: {
    triangles: 1722,
    spans: [
      [0, 1722, 'v12_block'], // 23907 … 24129
    ],
  },
  fixed__21785: {
    triangles: 7916,
    spans: [
      [0, 4368, 'v12_block'], // 23857 … 23965
      [4368, 4948, 'engine_shroud_left'], // 24512
      [7358, 7916, 'v12_block'], // 24816
    ],
  },
  fixed__21865: {
    triangles: 718,
    spans: [
      [0, 152, 'quarter_window_left'], // 24924
      [152, 304, 'quarter_window_right'], // 24925
      [304, 511, 'taillight_left'], // 25081
      [511, 718, 'taillight_right'], // 25082
    ],
  },
  fixed__22170: {
    triangles: 1611,
    spans: [
      [0, 1611, 'front_hood'], // 37838 … 37842
    ],
  },
  fixed__22247: {
    triangles: 86,
    spans: [
      [0, 86, 'front_hood'], // 37839
    ],
  },
  fixed__22636: {
    triangles: 11355,
    spans: [
      [0, 3246, 'engine_shroud_right'], // 24516
      [3246, 6503, 'engine_shroud_left'], // 24517
      [6503, 6723, 'body__arch'], // 25035
      [6723, 11037, 'v12_intake'], // 25038
    ],
  },
}

// Earlier saved presentations used one anchor for each pair of lamps.
export const lampPairs = [
  ['ReventonPart__headlights', 'ReventonPart__headlight_left', 'ReventonPart__headlight_right'],
  ['ReventonPart__taillights', 'ReventonPart__taillight_left', 'ReventonPart__taillight_right'],
] as const

/** Used by the presentation generator and its contract test, outside the render loop. */
export function reventonBindingInventory() {
  const triangles: Record<string, number> = {}
  const parts: Record<string, string[]> = {}
  for (const [name, batch] of Object.entries(fixedBatches)) {
    triangles[name] = batch.triangles
    const labels = new Set(batch.spans.map((span) => span[2]))
    for (const label of labels) {
      // Door mounts attach to existing GLB motion nodes, not synthetic anchors.
      if (label.startsWith('door_mount_') || label.startsWith('body__')) continue
      const sources = (parts['ReventonPart__' + label.split('__')[0]] ??= [])
      if (sources.includes(name)) continue
      sources.push(name)
    }
  }
  for (const [pair, left, right] of lampPairs)
    parts[pair] = [...new Set([...(parts[left] ?? []), ...(parts[right] ?? [])])]
  return { triangles, parts }
}
