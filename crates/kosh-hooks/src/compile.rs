//! TypeScript → JavaScript for hooks and org scripts, with `swc` in Rust (build spec 9.7). There
//! is no Node.js anywhere on the host.
//!
//! The pipeline: parse TypeScript, lint (no module system: no imports, no default or re-exports,
//! no dynamic `import()`, no `with`, no `debugger`, nothing named `__kosh*`), strip types, turn
//! `export function` / `export const` into plain declarations, inject a deadline tick at the top
//! of every function and loop body, emit, and wrap the whole in a strict-mode IIFE that returns
//! the exported bindings. Nothing is declared on the global object, which stays frozen.

use swc_core::common::{sync::Lrc, FileName, Globals, Mark, SourceMap, Spanned, DUMMY_SP, GLOBALS};
use swc_core::ecma::ast::{
    ArrowExpr, ArrowFunctionBody, BlockStmt, CallExpr, Callee, Constructor, DebuggerStmt, Decl,
    DoWhileStmt, Expr, ExprStmt, ForInStmt, ForOfStmt, ForStmt, Function, FunctionBody, Ident,
    Module, ModuleDecl, ModuleItem, Pass, Pat, Program, Stmt, WhileStmt, WithStmt,
};
use swc_core::ecma::codegen::to_code_default;
use swc_core::ecma::parser::{Parser, StringInput, Syntax, TsSyntax};
use swc_core::ecma::transforms::base::resolver;
use swc_core::ecma::transforms::typescript::strip;
use swc_core::ecma::visit::{Visit, VisitMut, VisitMutWith, VisitWith};

/// The name of the injected deadline check. User code may not use the `__kosh` prefix.
pub const TICK: &str = "__kosh_tick";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Diagnostic {
    pub line: u32,
    pub column: u32,
    pub message: String,
    /// A stable id for the rule, e.g. `syntax`, `no-import`, `reserved-name`.
    pub rule: &'static str,
}

impl std::fmt::Display for Diagnostic {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "{}:{}: {} [{}]",
            self.line, self.column, self.message, self.rule
        )
    }
}

/// A compiled script: an expression that evaluates to an object of the exported functions.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Compiled {
    pub js: String,
    pub exports: Vec<String>,
}

struct Lint<'a> {
    cm: &'a SourceMap,
    out: Vec<Diagnostic>,
}

impl Lint<'_> {
    fn push(
        &mut self,
        span: swc_core::common::Span,
        rule: &'static str,
        message: impl Into<String>,
    ) {
        let loc = self.cm.lookup_char_pos(span.lo);
        self.out.push(Diagnostic {
            line: loc.line as u32,
            column: loc.col.0 as u32 + 1,
            message: message.into(),
            rule,
        });
    }
}

impl Visit for Lint<'_> {
    fn visit_call_expr(&mut self, n: &CallExpr) {
        if matches!(n.callee, Callee::Import(_)) {
            self.push(
                n.span,
                "no-dynamic-import",
                "dynamic import() is not available to hooks and scripts",
            );
        }
        n.visit_children_with(self);
    }
    fn visit_with_stmt(&mut self, n: &WithStmt) {
        self.push(n.span, "no-with", "`with` is not allowed");
        n.visit_children_with(self);
    }
    fn visit_debugger_stmt(&mut self, n: &DebuggerStmt) {
        self.push(n.span, "no-debugger", "`debugger` is not allowed");
    }
    fn visit_ident(&mut self, n: &Ident) {
        if n.sym.starts_with("__kosh") {
            self.push(
                n.span,
                "reserved-name",
                format!("{} uses the reserved prefix __kosh", n.sym),
            );
        }
    }
}

fn tick_stmt() -> Stmt {
    Stmt::Expr(ExprStmt {
        span: DUMMY_SP,
        expr: Box::new(Expr::Call(CallExpr {
            callee: Callee::Expr(Box::new(Expr::Ident(Ident::new_no_ctxt(
                TICK.into(),
                DUMMY_SP,
            )))),
            ..Default::default()
        })),
    })
}

fn tick_block(body: &mut BlockStmt) {
    body.stmts.insert(0, tick_stmt());
}

fn tick_body(body: &mut FunctionBody) {
    body.stmts.insert(0, tick_stmt());
}

fn tick_loop_body(body: &mut Box<Stmt>) {
    match body.as_mut() {
        Stmt::Block(b) => tick_block(b),
        other => {
            let inner = std::mem::replace(
                other,
                Stmt::Empty(swc_core::ecma::ast::EmptyStmt { span: DUMMY_SP }),
            );
            *other = Stmt::Block(BlockStmt {
                stmts: vec![tick_stmt(), inner],
                ..Default::default()
            });
        }
    }
}

/// Injects the deadline tick at the top of every function body and loop body, so no loop or
/// recursion can outrun the wall-clock limit.
struct Ticks;

impl VisitMut for Ticks {
    // Functions, methods, getters and setters all carry a `Function`.
    fn visit_mut_function(&mut self, n: &mut Function) {
        n.visit_mut_children_with(self);
        if let Some(b) = &mut n.body {
            tick_body(b);
        }
    }
    fn visit_mut_arrow_expr(&mut self, n: &mut ArrowExpr) {
        n.visit_mut_children_with(self);
        if let ArrowFunctionBody::FunctionBody(b) = n.body.as_mut() {
            tick_body(b);
        }
    }
    fn visit_mut_constructor(&mut self, n: &mut Constructor) {
        n.visit_mut_children_with(self);
        if let Some(b) = &mut n.body {
            tick_body(b);
        }
    }
    fn visit_mut_for_stmt(&mut self, n: &mut ForStmt) {
        n.visit_mut_children_with(self);
        tick_loop_body(&mut n.body);
    }
    fn visit_mut_for_in_stmt(&mut self, n: &mut ForInStmt) {
        n.visit_mut_children_with(self);
        tick_loop_body(&mut n.body);
    }
    fn visit_mut_for_of_stmt(&mut self, n: &mut ForOfStmt) {
        n.visit_mut_children_with(self);
        tick_loop_body(&mut n.body);
    }
    fn visit_mut_while_stmt(&mut self, n: &mut WhileStmt) {
        n.visit_mut_children_with(self);
        tick_loop_body(&mut n.body);
    }
    fn visit_mut_do_while_stmt(&mut self, n: &mut DoWhileStmt) {
        n.visit_mut_children_with(self);
        tick_loop_body(&mut n.body);
    }
}

/// Compiles one hook or org script.
pub fn compile(path: &str, source: &str) -> Result<Compiled, Vec<Diagnostic>> {
    GLOBALS.set(&Globals::new(), || compile_inner(path, source))
}

fn compile_inner(path: &str, source: &str) -> Result<Compiled, Vec<Diagnostic>> {
    let cm: Lrc<SourceMap> = Default::default();
    let fm = cm.new_source_file(
        Lrc::new(FileName::Custom(path.to_owned())),
        source.to_owned(),
    );
    let mut parser = Parser::new(
        Syntax::Typescript(TsSyntax::default()),
        StringInput::from(&*fm),
        None,
    );
    let parsed = parser.parse_module();
    let mut lint = Lint {
        cm: &cm,
        out: Vec::new(),
    };
    for e in parser.take_errors() {
        lint.push(e.span(), "syntax", e.kind().msg().into_owned());
    }
    let module: Module = match parsed {
        Ok(m) => m,
        Err(e) => {
            lint.push(e.span(), "syntax", e.kind().msg().into_owned());
            return Err(lint.out);
        }
    };

    let mut exports = Vec::new();
    for item in &module.body {
        let ModuleItem::ModuleDecl(decl) = item else {
            continue;
        };
        match decl {
            ModuleDecl::ExportDecl(e) => match &e.decl {
                Decl::Fn(f) => exports.push(f.ident.sym.to_string()),
                Decl::Var(v) => {
                    for d in &v.decls {
                        if let Pat::Ident(i) = &d.name {
                            exports.push(i.id.sym.to_string());
                        } else {
                            lint.push(
                                d.span,
                                "export-shape",
                                "exported bindings must be simple names",
                            );
                        }
                    }
                }
                // Types and interfaces vanish with the types; anything else is not supported.
                Decl::TsInterface(_) | Decl::TsTypeAlias(_) => {}
                _ => lint.push(
                    e.span,
                    "export-shape",
                    "only functions and constants may be exported",
                ),
            },
            ModuleDecl::Import(i) if i.type_only => {}
            ModuleDecl::Import(i) => lint.push(
                i.span,
                "no-import",
                "imports are not available to hooks and scripts; each script is one file",
            ),
            ModuleDecl::ExportDefaultDecl(d) => lint.push(
                d.span,
                "no-default-export",
                "export default is not allowed; export named functions",
            ),
            ModuleDecl::ExportDefaultExpr(d) => lint.push(
                d.span,
                "no-default-export",
                "export default is not allowed; export named functions",
            ),
            ModuleDecl::ExportAll(d) => {
                lint.push(d.span, "no-reexport", "re-exports are not allowed")
            }
            ModuleDecl::ExportNamed(d) if d.type_only => {}
            ModuleDecl::ExportNamed(d) => lint.push(
                d.span,
                "no-export-list",
                "export lists are not allowed; export each function where it is declared",
            ),
            other => lint.push(
                other.span(),
                "no-module-syntax",
                "this module syntax is not supported in hooks and scripts",
            ),
        }
    }
    module.visit_with(&mut lint);
    if !lint.out.is_empty() {
        lint.out.sort_by_key(|d| (d.line, d.column));
        return Err(lint.out);
    }

    let unresolved = Mark::new();
    let top_level = Mark::new();
    let mut program = Program::Module(module);
    resolver(unresolved, top_level, true).process(&mut program);
    strip(unresolved, top_level).process(&mut program);
    let Program::Module(mut module) = program else {
        unreachable!("a module stays a module")
    };

    module.body = module
        .body
        .into_iter()
        .filter_map(|item| match item {
            ModuleItem::ModuleDecl(ModuleDecl::ExportDecl(e)) => {
                Some(ModuleItem::Stmt(Stmt::Decl(e.decl)))
            }
            ModuleItem::ModuleDecl(_) => None,
            stmt => Some(stmt),
        })
        .collect();
    module.visit_mut_with(&mut Ticks);

    let body = to_code_default(cm, None, &module);
    let ret = exports
        .iter()
        .map(|e| format!("{e}: {e}"))
        .collect::<Vec<_>>()
        .join(", ");
    Ok(Compiled {
        js: format!("(function () {{\n\"use strict\";\n{body}\nreturn {{ {ret} }};\n}})()"),
        exports,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strips_types_and_collects_exports() {
        let src = "interface E { to_status: string }\nexport function beforeStatusChange(event: E): void {\n  for (let i: number = 0; i < 3; i++) {}\n}\nexport const version: number = 1;\n";
        let c = compile("hooks/a.ts", src).unwrap();
        assert_eq!(c.exports, ["beforeStatusChange", "version"]);
        assert!(
            !c.js.contains("interface") && !c.js.contains(": number"),
            "{}",
            c.js
        );
        assert!(!c.js.contains("export "), "{}", c.js);
        assert_eq!(
            c.js.matches(TICK).count(),
            2,
            "function body and loop body: {}",
            c.js
        );
    }

    #[test]
    fn module_syntax_and_escape_hatches_are_rejected_with_positions() {
        let src = "import x from 'y';\nexport default function f() {}\nexport { g };\nfunction g() { const __kosh_tick = 1; debugger; return import('z'); }\n";
        let d = compile("hooks/b.ts", src).unwrap_err();
        let rules: Vec<_> = d.iter().map(|d| d.rule).collect();
        for r in [
            "no-import",
            "no-default-export",
            "no-export-list",
            "reserved-name",
            "no-debugger",
            "no-dynamic-import",
        ] {
            assert!(rules.contains(&r), "missing {r} in {d:?}");
        }
        assert_eq!(d[0].line, 1);
    }

    #[test]
    fn syntax_errors_carry_the_line() {
        let d = compile("hooks/c.ts", "export function f() {\n  let = ;\n}\n").unwrap_err();
        assert_eq!(d[0].rule, "syntax");
        assert_eq!(d[0].line, 2);
    }
}
