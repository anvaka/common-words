// The common words of code: the 100 most used words of each of the 32 languages of this site
// in 2022, 1151 words together. A cloud of a repository can be about what is left without
// them, as a cloud of prose is about what is left without the common words of English.
// Written by data-extract/commonCodeWords.mjs: change it there.
import { commonWords } from './commonWords.js';

const words = new Set((
  '0px 0x00 0x00000000 10px 1L 1px 20px 2L 2px 3px 4px 5px A ALTER AND API APPEND ARGN AS ' +
  'AUTO_INCREMENT Acc Action Add Aff Applications Argonaut Args Array Assert Assigned Attributes B ' +
  'BEGIN BGCOLOR BOOL Begin Bool Boolean Bundle Button ByteString C CACHE CC CGFloat CHARSET CHECK ' +
  'CLASS CLion CMAKE_INSTALL_COMPONENT CMAKE_INSTALL_CONFIG_NAME CMAKE_INSTALL_PREFIX CMake ' +
  'CMakeFiles COLLATE COMMAND COMMENT COMPONENT CONSTRAINT CR CREATE CSAHi CSS CXX Card Cat Class ' +
  'Clear Clone Cmd Col Collections Color Compatible CompileStatic Compiler Component Config ' +
  'Connection Console Contents Context Control Core Count Create Css D DEFAULT DEFINED DELETE ' +
  'DESCRIPTION DL DOM DROP DWORD Data Debug Decode Decoder Defines Destroy Diagnostics Dict Do ' +
  'Double Duel E ELSE END ENDIF ENGINE ENV EXISTS EXTERNALSYM Ecto Eff Effect Either Element Encode ' +
  'End Eq Err Error Errorf Events ExUnit Exception Exit Expect Expr F FALSE FONT FROM FSharp Fact ' +
  'False File Float Foldable FormattedMessage Forms Foundation Free From GHC GO Gax Generic Google ' +
  'GoogleApi H HH HP HTML Halogen Host Html Http I ID IF IFDEF INDEX INLINE INSERT INT INTEGER INTO ' +
  'IO IOException IS If Inc Index Indexed InnoDB Int Integer IntegerRing Interact Iteration Json ' +
  'Just KEY KEYS Kernel Key L LANGUAGE Length Link Linq List M MARK MATCHES MODULE Main Map ' +
  'Material Math Maybe Microsoft Mix Mock Mod Model ModelBase Modules Monad Msg MyISAM N NA NEXT ' +
  'NIL NO NONE NOT NSArray NSDictionary NSError NSInteger NSMutableArray NSString NULL Name Node ' +
  'None Note Nothing ON OR Object Ok Option Options Opts Override P PRIMARY Param PartialEq Phoenix ' +
  'Pid Plug Port Prelude Project PropTypes Properties Q Query R REGEX REPLACE React Reason ' +
  'RegisterEffect Request Res Rest Result Returns Row Runtime S SELECT SET SID SQL STATUS STREQUAL ' +
  'STRING Self Sender Seq Set Setups Show Signal SlamData Some Specification Ss Stack State ' +
  'StateData String Sub Sun Suppress Svg Symfony System T TABLE TABLES TD THREADSAFE TLabel TObject ' +
  'TR TRUE Tab Table Task Template Test Text The This Ticket Time True Ts Tuple Type Types Tzr ' +
  'UIApplication UIKit UIView UPDATE URI UndefOr Unit Unsafe VALUES VARCHAR Val Value Vec View ' +
  'WHERE WIN32 Warmup Windows Workspace X XCTAssertEqual Y YES _ _S __ __MODULE__ __init__ _config ' +
  'a aapt abort absolute action active add after agent alias align all alloc an and android ' +
  'androidx animated annotation ant apache api app append application are args arguments array as ' +
  'assembly assert assertEqual assertEquals assertThat assert_eq assert_equal ast attrs author auto ' +
  'await b back background base batch be before begin bg bigint bin binary bind bit bits block ' +
  'blockList body bold bool boolean border bottom box br break btn buffer build builder button by ' +
  'byte c c_int call callback can case cat catch cdr cell center cenv cfg changeset char character ' +
  'character_set_client chat chat_id child children chk cl class className classes client clj cljs ' +
  'clojure clone cls cmake cmakedefine cmd code codehaus col coll collection color column com ' +
  'command comment common companion completion component componentDidMount components compose cond ' +
  'condition config configuration conn connect connection cons const constructor contained ' +
  'container content context coq core coroutines count country cpo crate create cref crypto csid ' +
  'css cterm cterm01 cterm08 ctermbg ctermfg ctx cut cx d data datetime db dd declare decode ' +
  'decodeJson def default defer define defined defn defp defun delegate dependencies deps derive ' +
  'deriving describe destroy destructor dev df dflags dict dir direction directory disabled display ' +
  'div django dl do doc docs document dom double dropdown dt dx e e1 e2 each echo edit eff el elem ' +
  'element elif elixir elm else elseif empty encode end endfor endforeach endfunction endif ' +
  'endmacro endregion entry env eq equal erlang err error eval event ex example examples except ' +
  'exception exe exec exists exit expect expect_equal expected export exports exposing expr extends ' +
  'extension extern f f2cl fa false feature fff fg field fields file files final finally finish ' +
  'first flex float fmt fn fo focus font foo for forall foreach form format frame from fun func ' +
  'function g generated get getline github given global globals go google gradle grails groovy ' +
  'group gt guard gui gui01 gui08 gui0D guibg guifg h h2 h3 h4 has head head1 head2 header height ' +
  'hi hidden highlighting hover href hrl html http https i iNdEx icon id idea if ifdef ifndef ' +
  'ignore image impl implementation import important in inc include index indexPath inherited init ' +
  'initialState inline input insert install instance int integer intellij interface internal into ' +
  'io is isRequired is_list isset it item iter j jQuery java javascript javax jetbrains js json jsx ' +
  'junit k k8s key keyword kotlin kotlinx kwargs l label lambda lang last ldb left len length let ' +
  'li lib libraries library line link lisp list lists lnum local local_end log long loop lt lua m ' +
  'main make manually map margin mark match matches material math matrix max md media member menu ' +
  'message meta method min missing mob mob_groups mod model models moderation module moduledoc moz ' +
  'ms msg mut mutable my myFixture n na name names namespace nav navbar nbsp ndx0 ndx1 ndx2 ndx3 ' +
  'net netflix new next nil node none not np ns3 null number numeric o obj object object_Id of off ' +
  'offset ok omitempty on onChange onClick onCreate onepercent opacity open openapi opt option ' +
  'optional_params options opts or org os otherwise out output over overflow override p package ' +
  'padding page pairs panel para param params pass paste paste0 path pathname php pkg player plot ' +
  'plugin plugins pointer pos position post ppr pragma pre preventDefault print printf private ' +
  'procedure progn program project prop propTypes property props protected prototype psi pub public ' +
  'pure purescript push px q qualified query quot quote qview1 qview2 qview3 qw r radius raise ' +
  'range rdname react read receive receiver redux ref refer region rel relative release remarks ' +
  'render req request require res resource resp response result return returns rgba right ring ' +
  'router row rtl s savedInstanceState saved_cs_client scala scheduler script scripts search ' +
  'section see select selector self sep seq serde set setState setc setf setlocal setq settings ' +
  'setup shadow share shift should show sid silent since size size_t socket solid source span spark ' +
  'spec spinnaker spock springframework sql src st start state static status std stdcall stop str ' +
  'stream strict string strong struct structure style styles stylesheet sub subscriptions ' +
  'substitute summary super support swift switch symbol syn syntax sys t table tableView tag target ' +
  'tcx td template tensorflow term test testing text th that the theme then this thread throw ' +
  'throws ticket time timestamp tinyint title tmp to toString token top tostring tp tr transform ' +
  'transition transparent true try ty type typedef typename typeof types u u32 ui uint32 uint32_t ' +
  'uk ul undef undefined unique2 unit unless unsafe unsafeCoerce unsigned unwrap update url use ' +
  'user uses using usize usr utf8 utf8_unicode_ci util v v1 val value values var varchar vector ' +
  'version vertical view viewDidLoad vim virtual void w warnings we webkit weight when where ' +
  'whereClauses which while widget width will window with withDefault withObjectPtr wrapper write ' +
  'www wxWindow x x0 x1 xs xsl y you your ~ ~p ← → ∀ ∷'
).split(' '));

/**
 * What a cloud of code leaves out when it leaves out the common words: a word that is
 * common in some language as it is written, and a common English word (code has comments)
 * however it is written. It answers has(word), as a set does.
 */
export const commonInCode = {
  has: (word) => words.has(word) || commonWords.has(word.toLowerCase())
};
