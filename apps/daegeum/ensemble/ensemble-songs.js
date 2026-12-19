/* ==========================================================================
   합주·편곡 예제곡 — 악기 홈티처 3종 공용 (악보 서재 1.7.7 편곡 엔진용)
   --------------------------------------------------------------------------
   · 작은별·환희의 송가·메리의 어린 양·런던브리지·미뉴에트 G장조·그린슬리브스:
     퍼블릭 도메인 멜로디(실음 C 기준 · 플루트 홈티처 instrument.js 와 같은 음)
   · 로망스(작자 미상) 도입부: 악보 서재 예제 미디(midi/romanza.mid)
   바깥으로 내보내는 것: window.EnsembleSongs
     EnsembleSongs.list()            [{ id, title, sub, level, tempo, bars }]
     EnsembleSongs.toScore(id)       window.Score 모델로 변환한 곡(없으면 null)
   ========================================================================== */
(function (global) {
  'use strict';
  var LIST = [
    {
      "id": "twinkle",
      "title": "작은별",
      "composer": "프랑스 민요",
      "sub": "프랑스 민요 · 멜로디와 박자 익히기",
      "level": "쉬움",
      "tempo": 84,
      "ts": [
        4,
        4
      ],
      "key": 0,
      "bars": [
        [
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          }
        ],
        [
          {
            "m": 69,
            "d": 1
          },
          {
            "m": 69,
            "d": 1
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          }
        ],
        [
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 60,
            "d": 2
          }
        ],
        [
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 62,
            "d": 2
          }
        ],
        [
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 62,
            "d": 2
          }
        ],
        [
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          }
        ],
        [
          {
            "m": 69,
            "d": 1
          },
          {
            "m": 69,
            "d": 1
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          }
        ],
        [
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 60,
            "d": 2
          }
        ]
      ]
    },
    {
      "id": "ode",
      "title": "환희의 송가",
      "composer": "",
      "sub": "베토벤 교향곡 9번 · 첫 멜로디 연습",
      "level": "쉬움",
      "tempo": 76,
      "ts": [
        4,
        4
      ],
      "key": 0,
      "bars": [
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          }
        ],
        [
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          }
        ],
        [
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          }
        ],
        [
          {
            "m": 64,
            "d": 1.5
          },
          {
            "m": 62,
            "d": 0.5
          },
          {
            "m": 62,
            "d": 2
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          }
        ],
        [
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          }
        ],
        [
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          }
        ],
        [
          {
            "m": 62,
            "d": 1.5
          },
          {
            "m": 60,
            "d": 0.5
          },
          {
            "m": 60,
            "d": 2
          }
        ]
      ]
    },
    {
      "id": "mary",
      "title": "메리의 어린 양",
      "composer": "",
      "sub": "미·레·도 — 낮은 음역 손가락 익히기",
      "level": "쉬움",
      "tempo": 88,
      "ts": [
        4,
        4
      ],
      "key": 0,
      "bars": [
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 2
          }
        ],
        [
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 62,
            "d": 2
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 60,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          }
        ],
        [
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 62,
            "d": 1
          }
        ],
        [
          {
            "m": 60,
            "d": 4
          }
        ]
      ]
    },
    {
      "id": "london",
      "title": "런던브리지",
      "composer": "전통 동요",
      "sub": "전통 동요 · 4분음표와 2분음표",
      "level": "쉬움",
      "tempo": 92,
      "ts": [
        4,
        4
      ],
      "key": 0,
      "bars": [
        [
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 69,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 62,
            "d": 1
          },
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 65,
            "d": 2
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 69,
            "d": 1
          },
          {
            "m": 67,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          }
        ],
        [
          {
            "m": 64,
            "d": 1
          },
          {
            "m": 65,
            "d": 1
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 62,
            "d": 2
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 64,
            "d": 2
          },
          {
            "m": 60,
            "d": 2
          }
        ]
      ]
    },
    {
      "id": "minuet",
      "title": "미뉴에트 G장조",
      "composer": "Petzold (옛 바흐 작품집)",
      "sub": "Petzold(옛 바흐 작품집) · 첫 구절 · G장조와 8분음표",
      "level": "중급",
      "tempo": 96,
      "ts": [
        3,
        4
      ],
      "key": 1,
      "bars": [
        [
          {
            "m": 74,
            "d": 1
          },
          {
            "m": 67,
            "d": 0.5
          },
          {
            "m": 69,
            "d": 0.5
          },
          {
            "m": 71,
            "d": 0.5
          },
          {
            "m": 72,
            "d": 0.5
          }
        ],
        [
          {
            "m": 74,
            "d": 1
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 76,
            "d": 1
          },
          {
            "m": 72,
            "d": 0.5
          },
          {
            "m": 74,
            "d": 0.5
          },
          {
            "m": 76,
            "d": 0.5
          },
          {
            "m": 78,
            "d": 0.5
          }
        ],
        [
          {
            "m": 79,
            "d": 1
          },
          {
            "m": 67,
            "d": 2
          }
        ],
        [
          {
            "m": 72,
            "d": 1
          },
          {
            "m": 74,
            "d": 0.5
          },
          {
            "m": 72,
            "d": 0.5
          },
          {
            "m": 71,
            "d": 0.5
          },
          {
            "m": 69,
            "d": 0.5
          }
        ],
        [
          {
            "m": 71,
            "d": 1
          },
          {
            "m": 72,
            "d": 0.5
          },
          {
            "m": 71,
            "d": 0.5
          },
          {
            "m": 69,
            "d": 0.5
          },
          {
            "m": 67,
            "d": 0.5
          }
        ],
        [
          {
            "m": 66,
            "d": 1
          },
          {
            "m": 67,
            "d": 0.5
          },
          {
            "m": 69,
            "d": 0.5
          },
          {
            "m": 71,
            "d": 1
          }
        ],
        [
          {
            "m": 69,
            "d": 3
          }
        ]
      ]
    },
    {
      "id": "greensleeves",
      "title": "그린슬리브스",
      "composer": "영국 전통곡",
      "sub": "영국 전통곡 · 단조와 3박자 흐름",
      "level": "중급",
      "tempo": 72,
      "ts": [
        3,
        4
      ],
      "key": 0,
      "bars": [
        [
          {
            "m": 69,
            "d": 1
          },
          {
            "m": 72,
            "d": 2
          }
        ],
        [
          {
            "m": 74,
            "d": 1
          },
          {
            "m": 76,
            "d": 1.5
          },
          {
            "m": 77,
            "d": 0.5
          }
        ],
        [
          {
            "m": 76,
            "d": 2
          },
          {
            "m": 74,
            "d": 1
          }
        ],
        [
          {
            "m": 71,
            "d": 1.5
          },
          {
            "m": 72,
            "d": 0.5
          },
          {
            "m": 74,
            "d": 1
          }
        ],
        [
          {
            "m": 72,
            "d": 2
          },
          {
            "m": 69,
            "d": 1
          }
        ],
        [
          {
            "m": 69,
            "d": 1.5
          },
          {
            "m": 68,
            "d": 0.5
          },
          {
            "m": 69,
            "d": 1
          }
        ],
        [
          {
            "m": 71,
            "d": 2
          },
          {
            "m": 68,
            "d": 1
          }
        ],
        [
          {
            "m": 69,
            "d": 3
          }
        ]
      ]
    }
  ];
  var ROMANZA_B64 = "TVRoZAAAAAYAAQADAeBNVHJrAAAAMwD/AxzroZzrp53siqQgKFJvbWFuY2UgQW7Ds25pbW8pAP9RAwnzjQD/WAQDAhgIAP8vAE1UcmsAAAIVAP8DCeupnOuhnOuUlADAGQCQTFyDVoBMQAqQR1yDVoBHQAqQSFyDVoBIQAqQR1yHNoBHQAqQQ1yDVoBDQAqQRVyDVoBFQAqQR1yDVoBHQAqQSFyDVoBIQAqQSlyHNoBKQAqQR1yDVoBHQAqQTFyDVoBMQAqQR1yDVoBHQAqQSFyDVoBIQAqQR1yHNoBHQAqQQ1yDVoBDQAqQRVyDVoBFQAqQQ1yDVoBDQAqQQFyDVoBAQAqQPlyLFoA+QAqQQFyDVoBAQAqQQlyDVoBCQAqQQ1yDVoBDQAqQR1yHNoBHQAqQRVyDVoBFQAqQQ1yDVoBDQAqQRVyDVoBFQAqQR1yDVoBHQAqQSFyHNoBIQAqQR1yDVoBHQAqQRVyDVoBFQAqQQ1yDVoBDQAqQQlyDVoBCQAqQQ1yHNoBDQAqQQFyDVoBAQAqQQlyDVoBCQAqQQFyDVoBAQAqQPlyDVoA+QAqQQFyLFoBAQAqQTFyDVoBMQAqQR1yDVoBHQAqQSFyDVoBIQAqQR1yHNoBHQAqQQ1yDVoBDQAqQRVyDVoBFQAqQR1yDVoBHQAqQSFyDVoBIQAqQSlyHNoBKQAqQR1yDVoBHQAqQTFyDVoBMQAqQR1yDVoBHQAqQSFyDVoBIQAqQR1yHNoBHQAqQQ1yDVoBDQAqQRVyDVoBFQAqQQ1yDVoBDQAqQQFyDVoBAQAqQPlyLFoA+QAD/LwBNVHJrAAAFIQD/AwbrsJjso7wAwRgAkTQ+gWiBNEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkS8+gWiBL0AIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkTQ+gWiBNEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkS8+gWiBL0AIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkTQ+gWiBNEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkS8+gWiBL0AIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkS0+gWiBLUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkSg+gWiBKEAIkS8+gWiBL0AIkTQ+gWiBNEAIkS8+gWiBL0AIkTQ+gWiBNEAIkS8+gWiBL0AIkTA+gWiBMEAIkTc+gWiBN0AIkTw+gWiBPEAIkTc+gWiBN0AIkTw+gWiBPEAIkTc+gWiBN0AIkS0+gWiBLUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkTA+gWiBMEAIkTc+gWiBN0AIkTw+gWiBPEAIkTc+gWiBN0AIkTw+gWiBPEAIkTc+gWiBN0AIkS0+gWiBLUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkTI+gWiBMkAIkTk+gWiBOUAIkT4+gWiBPkAIkTk+gWiBOUAIkT4+gWiBPkAIkTk+gWiBOUAIkSs+gWiBK0AIkTI+gWiBMkAIkTc+gWiBN0AIkTI+gWiBMkAIkTc+gWiBN0AIkTI+gWiBMkAIkS0+gWiBLUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkSg+gWiBKEAIkS8+gWiBL0AIkTQ+gWiBNEAIkS8+gWiBL0AIkTQ+gWiBNEAIkS8+gWiBL0AIkTQ+gWiBNEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkS8+gWiBL0AIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkTQ+gWiBNEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkS8+gWiBL0AIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkTQ+gWiBNEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkUA+gWiBQEAIkTs+gWiBO0AIkS8+gWiBL0AIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkT4+gWiBPkAIkTc+gWiBN0AIkS0+gWiBLUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkTk+gWiBOUAIkTQ+gWiBNEAIkSg+gWiBKEAIkS8+gWiBL0AIkTQ+gWiBNEAIkS8+gWiBL0AIkTQ+gWiBNEAIkS8+gWiBL0AA/y8A";


  /* 국악 홈티처 1.0.0 — 전래 민요·정악 예제곡 4곡 추가 */
  LIST.push.apply(LIST, [{"id": "arirang", "title": "아리랑 (본조·경기민요)", "composer": "경기민요 (전래)", "sub": "경기민요 · 세마치 9/8 · 단소·대금 5음 가락", "level": "쉬움", "tempo": 88, "ts": [9, 8], "key": -4, "bars": [[{"m": 68, "d": 1.5}, {"m": 70, "d": 0.5}, {"m": 68, "d": 0.5}, {"m": 70, "d": 0.5}, {"m": 73, "d": 1.5}], [{"m": 75, "d": 1.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 73, "d": 0.5}], [{"m": 70, "d": 1.5}, {"m": 68, "d": 0.5}, {"m": 70, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 1.5}], [{"m": 73, "d": 1.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 1.5}, {"m": 73, "d": 1}], [{"m": 80, "d": 3}, {"m": 80, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}], [{"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 70, "d": 0.5}, {"m": 68, "d": 0.5}, {"m": 73, "d": 1.5}], [{"m": 75, "d": 1.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 73, "d": 0.5}], [{"m": 70, "d": 1.5}, {"m": 68, "d": 0.5}, {"m": 70, "d": 0.5}, {"m": 68, "d": 1.5}, {"r": 0.5}]]}, {"id": "doraji", "title": "도라지타령 (경기민요)", "composer": "경기민요 (전래)", "sub": "경기민요 · 세마치 9/8 · 흥겹게", "level": "쉬움", "tempo": 100, "ts": [9, 8], "key": -4, "bars": [[{"m": 77, "d": 1}, {"m": 77, "d": 0.5}, {"m": 77, "d": 1.5}, {"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 0.5}], [{"m": 77, "d": 1.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 1.5}], [{"m": 77, "d": 1}, {"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 70, "d": 0.5}, {"m": 73, "d": 0.5}], [{"m": 75, "d": 1.5}, {"m": 73, "d": 0.5}, {"m": 70, "d": 0.5}, {"m": 68, "d": 0.5}, {"m": 70, "d": 1.5}], [{"m": 75, "d": 1}, {"m": 77, "d": 0.5}, {"m": 80, "d": 1.5}, {"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 0.5}], [{"m": 75, "d": 1.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 73, "d": 1.5}], [{"m": 70, "d": 1.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 1.5}, {"m": 73, "d": 1}], [{"m": 68, "d": 2}, {"r": 2.5}]]}, {"id": "pungnyeon", "title": "풍년가 (경기민요)", "composer": "경기민요 (전래)", "sub": "경기민요 · 굿거리 12/8", "level": "중급", "tempo": 92, "ts": [12, 8], "key": -4, "bars": [[{"m": 73, "d": 1.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 80, "d": 1.5}, {"m": 77, "d": 0.5}, {"m": 80, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 1.5}], [{"m": 75, "d": 1.5}, {"m": 77, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 70, "d": 1.5}, {"m": 68, "d": 0.5}, {"m": 70, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 1.5}], [{"m": 77, "d": 1.5}, {"m": 80, "d": 0.5}, {"m": 77, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 1.5}, {"m": 70, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 1.5}], [{"m": 70, "d": 1.5}, {"m": 70, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 0.5}, {"m": 77, "d": 1.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 0.5}, {"m": 70, "d": 0.5}, {"m": 68, "d": 1.5}]]}, {"id": "cheonnyeon", "title": "천년만세 (정악 풍류)", "composer": "정악 (전래)", "sub": "정악 · 3/4 · 계면가락도드리 첫 가락", "level": "중급", "tempo": 56, "ts": [3, 4], "key": -4, "bars": [[{"m": 73, "d": 2}, {"m": 75, "d": 1}], [{"m": 77, "d": 1.5}, {"m": 75, "d": 0.5}, {"m": 73, "d": 1}], [{"m": 75, "d": 2}, {"m": 73, "d": 1}], [{"m": 70, "d": 1.5}, {"m": 73, "d": 0.5}, {"m": 70, "d": 1}], [{"m": 68, "d": 3}], [{"m": 70, "d": 1.5}, {"m": 73, "d": 0.5}, {"m": 75, "d": 1}], [{"m": 73, "d": 2}, {"m": 70, "d": 1}], [{"m": 68, "d": 3}]]}]);

  function byId(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; }

  function list() {
    var out = LIST.map(function (s) { return { id: s.id, title: s.title, sub: s.sub, level: s.level, tempo: s.tempo, bars: s.bars.length, ts: s.ts }; });
    out.push({ id: 'romanza', title: '로망스 (작자 미상) 도입부', sub: 'Anon. · 퍼블릭 도메인 · 미디 예제', level: '중급', tempo: 60, bars: 0, ts: [3, 4] });
    return out;
  }

  function emptyScoreOf(S, title, composer, tempo, ts, key) {
    return S.emptyScore({ title: title, composer: composer || '', tempo: tempo, ts: ts, key: key || 0, source: 'builtin' });
  }

  function toScore(id) {
    var S = global.Score;
    if (!S) return null;
    if (id === 'romanza') {
      var bin = global.atob(ROMANZA_B64), bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var sc = S.fromMidi(bytes.buffer, '로망스 (작자 미상) 도입부');
      sc.composer = 'Anon. (퍼블릭 도메인)';
      sc.title = '로망스 (작자 미상) 도입부';
      sc.source = 'builtin';
      return sc;
    }
    var src = byId(id);
    if (!src) return null;
    var score = emptyScoreOf(S, src.title, src.composer, src.tempo, src.ts, src.key);
    var part = S.blankPart('piano', { name: '멜로디', role: 'melody' });
    part.clef = 'treble'; part.staves = 1; part.strings = null;
    src.bars.forEach(function (bar) {
      var beats = bar.map(function (e) {
        if (e.r != null) return { d: e.r, rest: true, notes: [] };
        return { d: e.d, rest: false, notes: [{ midi: e.m, dur: e.d, vel: 88 }] };
      });
      part.measures.push({ ts: src.ts.slice(), beats: beats });
    });
    score.parts = [part];
    score.meta = { builtin: true, songId: src.id };
    return score;
  }

  global.EnsembleSongs = { LIST: LIST, list: list, toScore: toScore, byId: byId };
})(window);
