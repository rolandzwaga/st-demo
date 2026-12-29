; The loading screen comes alive: blood rises through the letters as the disk is read.
;
; The scarlet colours of the logo, 8 to 15, are the violet ones, 0 to 7, with plane 3 added.
; So without plane 3 the letters are of dead, cold metal. Blood is nothing but plane 3, from
; the bottom up to a surface with waves on it.
;
; How high it has to be, the DMA chip says: its address counter is where the disk is read to.
; It takes the blood up to LOADING_LINES. What is left to do after that takes the rest.
;
; This is in front of the picture, as that is all of the demo there is while the disk is read.
; tools/graphics/loading.ts makes the waves and has a model of it.
;
; The ROM is in charge of the interrupts until everything is loaded. It calls loading_vbl
; from its queue, once per frame.
;
; System variables: The Concise Atari ST Reference Guide, appendix A. The counter: the same,
; appendix B. That the ROM saves all registers for the queue: EmuTOS 1.4, bios/vectors.S.

LOADING_COLUMNS equ     40              ; of 8 pixels
LOADING_LINES   equ     150             ; how high the blood is when the disk has been read
LOADING_ONE     equ     128             ; one line, in loading_level
LOADING_FULL    equ     (200+4)*LOADING_ONE ; the deepest trough of the waves is above the screen
LOADING_SPEED   equ     96              ; the most it rises in a frame
LOADING_HASTE   equ     2*LOADING_ONE   ; and when nothing else is left to wait for
LOADING_WAVE    equ     64              ; frames until the waves are where they were
LOADING_WAVES   equ     2*(LOADING_WAVE+LOADING_COLUMNS) ; bytes of one of the two

; loading_begin: show the picture without blood, and have it rise from now on.
;
; In:       a0.l  where the rest of the payload is loaded to; d0.l  how many bytes it is
; Changes:  d0-d2, a0-a2
; Stack:    8 bytes beyond the return address
; Memory:   32,000 bytes below _memtop, where nothing is loaded to; the video base and the
;           resolution; the ROM's queue of vertical blank routines
; Interrupts: safe with them on
; Takes:    3 frames. Needs supervisor mode.
loading_begin:
        move.l  a0,loading_from
        move.l  d0,loading_bytes
        divu.w  #LOADING_LINES,d0
        addq.w  #1,d0
        move.w  d0,loading_line
        move.l  _memtop.w,d0
        subi.l  #32000,d0
        clr.b   d0                      ; a screen begins at a multiple of 256
        move.l  d0,loading_screen
        movea.l d0,a1
        lea     loading_picture,a0
        move.w  #32000/8-1,d1
.dead:  move.l  (a0)+,(a1)+
        move.w  (a0)+,(a1)+
        clr.w   (a1)+
        addq.l  #2,a0
        dbra    d1,.dead
        move.b  #SHIFT_LOW,shift_mode.w ; the ROM starts with what it was before a reset
        lsr.w   #8,d0
        move.b  d0,video_base_low.w
        swap    d0
        move.b  d0,video_base_high.w

        movea.l _vblqueue.w,a0          ; the first place is the ROM's own
        move.w  _nvbls.w,d0
        subq.w  #2,d0
.slot:  addq.l  #4,a0
        tst.l   (a0)
        dbeq    d0,.slot
        bne.s   .done                   ; there is none: a loading screen that stands still
        move.l  a0,loading_slot
        move.l  #loading_vbl,(a0)
.done:  rts

; loading_end_wait: let the blood rise to the top, and end it.
;
; Changes:  d0, a0
; Stack:    none beyond the return address
; Memory:   the ROM's queue
; Interrupts: must be on, with the ROM's handlers in place
; Takes:    no more than two seconds, and next to nothing when it is there
loading_end_wait:
        move.l  loading_slot(pc),d0
        beq.s   .none
        movea.l d0,a0
        move.l  loading_bytes(pc),loading_there
        move.w  #LOADING_HASTE,loading_speed
.rise:  cmpi.w  #LOADING_FULL,loading_level
        bcs.s   .rise
        move.w  loading_frame(pc),d0    ; and once more, for the other half of the columns
.last:  cmp.w   loading_frame(pc),d0
        beq.s   .last
        clr.l   (a0)
.none:  rts

; loading_vbl: called by the ROM in every vertical blank.
;
; Changes:  d0-d1, d4-d7, a0-a5. The ROM has saved them.
; Stack:    none beyond the return address
; Memory:   plane 3 of loading_screen
; Interrupts: in the ROM's, at level 4. Has to be short: a sector that is late costs a whole
;           turn of the disk.
loading_vbl:
; How much is there. The counter may move on while it is read. That can give a wrong number,
; so the blood only rises slowly, and never falls.
        moveq   #0,d0
        move.b  dma_count_high.w,d0
        swap    d0
        move.b  dma_count_mid.w,d0
        lsl.w   #8,d0
        move.b  dma_count_low.w,d0
        sub.l   loading_from(pc),d0
        cmp.l   loading_bytes(pc),d0
        bhi.s   .known                  ; it is somewhere else
        cmp.l   loading_there(pc),d0
        bls.s   .known
        move.l  d0,loading_there
.known: move.l  loading_there(pc),d0
        move.w  #LOADING_FULL,d1
        cmp.l   loading_bytes(pc),d0
        beq.s   .goal
        divu.w  loading_line(pc),d0
        lsl.w   #7,d0                   ; times LOADING_ONE
        move.w  d0,d1
.goal:  move.w  loading_level(pc),d4
        sub.w   d4,d1
        bls.s   .level
        cmp.w   loading_speed(pc),d1
        bls.s   .rise
        move.w  loading_speed(pc),d1
.rise:  add.w   d1,d4
        move.w  d4,loading_level
.level: lsr.w   #7,d4

; Two waves, one in each direction. In even frames the even columns follow them, in odd
; frames the odd ones.
        move.w  loading_frame(pc),d0
        addq.w  #1,d0
        move.w  d0,loading_frame
        moveq   #1,d5
        and.w   d0,d5                   ; the first column
        andi.w  #LOADING_WAVE-1,d0
        add.w   d0,d0
        add.w   d5,d5
        lea     loading_waves(pc),a3
        lea     LOADING_WAVES+2*LOADING_WAVE(a3),a4
        suba.w  d0,a4
        adda.w  d0,a3
        adda.w  d5,a3
        adda.w  d5,a4
        lea     loading_rows(pc),a5
        add.w   d4,d4
        adda.w  d4,a5                   ; a5  the line at which a surface without waves is

        lea     loading_surface(pc),a0
        adda.w  d5,a0
        lsr.w   #1,d5                   ; the second column is 1 byte further, the third one 8
        movea.l loading_screen(pc),a1
        lea     6(a1,d5.w),a1           ; a1  the first line of the column in plane 3
        lea     loading_picture+6,a2
        adda.w  d5,a2                   ; a2  and in the picture
        move.w  #160,d6
        moveq   #LOADING_COLUMNS/2-1,d7
.column:
        move.w  (a3),d0
        add.w   (a4),d0
        addq.l  #4,a3
        addq.l  #4,a4
        move.w  (a5,d0.w),d0            ; up to this line, from the one before
        move.w  (a0),d1
        cmp.w   d0,d1
        beq.s   .next
        bcs.s   .fall
.up:    sub.w   d6,d1
        move.b  (a2,d1.w),(a1,d1.w)
        cmp.w   d0,d1
        bne.s   .up
        bra.s   .there
.fall:  clr.b   (a1,d1.w)
        add.w   d6,d1
        cmp.w   d0,d1
        bne.s   .fall
.there: move.w  d0,(a0)
.next:  addq.l  #4,a0
        addq.l  #8,a1
        addq.l  #8,a2
        dbra    d7,.column
        rts

loading_from:   ds.l    1               ; where the rest of the payload begins
loading_bytes:  ds.l    1               ; how long it is
loading_there:  ds.l    1               ; and how much of it has come
loading_screen: ds.l    1
loading_slot:   ds.l    1               ; our place in the ROM's queue
loading_line:   ds.w    1               ; bytes that let the blood rise by one line
loading_level:  ds.w    1               ; how high it is
loading_speed:  dc.w    LOADING_SPEED
loading_frame:  ds.w    1
; Of each column: the first line with blood, times 160.
loading_surface: dcb.w  LOADING_COLUMNS,200*160
loading_waves:                          ; two of them, and then the lines, times 160, that
        incbin  "loading.tab"           ; surfaces from -4 to 208 are at
loading_rows    equ     loading_waves+2*LOADING_WAVES+2*4
