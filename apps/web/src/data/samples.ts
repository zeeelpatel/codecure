export interface LanguageOption {
  id: string;
  label: string;
  monacoLang: string;
  sampleCode: string;
}

export const LANGUAGES: LanguageOption[] = [
  {
    id: "python",
    label: "Python",
    monacoLang: "python",
    sampleCode: `def calculate_average(numbers):
    total = 0
    for n in numbers
        total += n
    return total / len(numbers)

print("Average:", calculate_average([10, 20, 30]))`,
  },
  {
    id: "javascript",
    label: "JavaScript",
    monacoLang: "javascript",
    sampleCode: `function greetUsers(users) {
  for (let i = 0; i <= users.length; i++) {
    console.log("Hello, " + users[i].toUpperCase());
  }
}

greetUsers(["Alice", "Bob"]);`,
  },
  {
    id: "cpp",
    label: "C++",
    monacoLang: "cpp",
    sampleCode: `#include <iostream>
using namespace std;

int main() {
    int a = 10, b = 20
    cout << "Sum: " << a + b << endl;
    return 0;
}`,
  },
  {
    id: "java",
    label: "Java",
    monacoLang: "java",
    sampleCode: `public class Main {
    public static void main(String[] args) {
        String name = "CodeCure";
        System.out.println("Welcome to " + nam);
    }
}`,
  },
  {
    id: "typescript",
    label: "TypeScript",
    monacoLang: "typescript",
    sampleCode: `function add(a: number, b: number): number {
  return a + b;
}

console.log(add(5, "10"));`,
  },
];