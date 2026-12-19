# GATE CSE PYQ

A GATE-style practice interface for the GATE CSE previous year questions in the GATE Overflow volumes.

## Open it

Double-click `index.html`. It works straight from disk, so you don't need a server.
If your browser blocks local files, run this inside the folder instead and open http://127.0.0.1:8765:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

## Rebuild the question bank from the PDFs

```bash
pip install -r requirements.txt
python3 extract.py ~/Downloads/filter1_volume1.pdf ~/Downloads/filter1_volume2.pdf ~/Downloads/filter1_volume3.pdf
```

`extract.py` reads each PDF and does the following:
- Reads subjects and subtopics from the PDF bookmarks.
- Finds every question header, such as `4.1.3 Adder: GATE CSE 1997 | Question: 2.5`, and crops the question
  (including questions that run over two pages) into `images/v<volume>/<number>.png`. The math in these PDFs is
  drawn as small images, so a crop keeps every formula and figure exactly as printed.
- Reads the tags, the GATE Overflow answer link, and the answer from the "Answer Keys" table at the end of each chapter.
- Sets the question type: MCQ, MSQ, NAT, or Descriptive (descriptive questions have no answer key).
- Writes everything to `data/questions.js`.

## Files

| Path | What it is |
|---|---|
| `index.html` | Home page: candidate name, subject, subtopic, order, duration |
| `exam.html` | Exam screen: sections, palette, timer, calculator, results, review |
| `assets/calculator.js` | Scientific calculator, laid out like the GATE one |
| `assets/exam.js` | Exam logic: question states, scoring, results |
| `extract.py` | PDF to question-bank extractor |

## Marking

- MCQ: +marks for a correct answer, and -1/3 of the marks for a wrong one.
- MSQ: you must pick exactly the right set of options. There is no negative marking.
- NAT: the answer counts if it falls inside the answer-key range. There is no negative marking.
- Descriptive questions, and questions with no answer key, are not scored.
- If a question's answer key is "marks to all", everyone gets its marks.
